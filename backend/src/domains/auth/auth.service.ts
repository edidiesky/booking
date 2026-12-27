import bcrypt from "bcryptjs";
import { randomInt } from "crypto";
import jwt from "jsonwebtoken";
import { nanoid } from "nanoid";
import { v4 as uuid } from "uuid";
import redisClient from "../../config/redis";
import { userRepository } from "./auth.repository";
import { accountService } from "./account.service";
import { auditRepository } from "../audit/audit.repository";
import { AppError } from "../../utils/AppError";
import logger from "../../utils/logger";
import { requestContext } from "../../context/requestContext";
import { JWTPayload, UserType } from "../../types";
import { withTransaction } from "@booking/shared";
import { publishNotifyAuthOtp } from "../../messaging/publisher";
import { authenticator } from "otplib";
import QRCode from "qrcode";
import { OAuth2Client } from "google-auth-library";
import { auditEventRepository } from "../audit/auditEvent.repository";
import { sessionVersionRepository } from "./sessionVersion.repository";
import { sessionRepository } from "../session/session.repository";
import { idleTrackingRepository } from "./idleTracking.repository";
import { instrumentService } from "../../utils/instrumentService";
import { measureAuthOp } from "../../utils/metrics";
import type {
  AuthTokens,
  LoginInput,
  SessionDeviceMeta,
  TwoFactorChallenge,
} from "./auth.dto";
import { MAX_ATTEMPTS, clearAttempts, countAttempt } from "./authCode";

export type { AuthTokens, LoginInput, SessionDeviceMeta };

const googleClient = new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI,
);

// Compared against when the email is unknown so response time does not
// reveal whether an account exists.
const DUMMY_PASSWORD_HASH =
  "$2a$12$zYoOOh8CJUX/IAK5dssKQOAmO6s2p/bmlGV8Cxv8jaf5svZkvLkqq";

const TWO_FACTOR_CHALLENGE_TTL_SEC = 5 * 60;
const twoFactorChallengeKey = (token: string) => `2fa-challenge:${token}`;

export const JWT_EXPIRY_SEC = 15 * 60;
const REFRESH_EXPIRY_SEC = 7 * 24 * 60 * 60;

const refreshKey = (token: string) => `refresh:${token}`;
export const blocklistKey = (userId: string) => `blocklist:${userId}`;

function signAccessToken(
  payload: JWTPayload,
  sessionId: string,
  sessionVersion: number,
): string {
  return jwt.sign(
    { user: payload, sessionId, sessionVersion },
    process.env.JWT_SECRET!,
    {
      expiresIn: JWT_EXPIRY_SEC,
      issuer: "booking-platform",
      audience: "booking-client",
    },
  );
}

export class AuthService {
  async refreshToken(
    token: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const raw = await redisClient.get(refreshKey(token));
    if (!raw) throw AppError.unauthorized("Invalid or expired refresh token.");

    const data = JSON.parse(raw) as {
      userId: string;
      userType: UserType;
      name: string;
      tenantId?: string;
      sessionId?: string;
    };

    if (!data.sessionId) {
      // Force re-login for pre-session refresh tokens
      await redisClient.del(refreshKey(token));
      throw AppError.unauthorized("Session expired. Please log in again.");
    }

    const session = await sessionRepository.findById(data.sessionId);
    if (!session || session.revoked_at) {
      await redisClient.del(refreshKey(token));
      throw AppError.unauthorized("Session expired. Please log in again.");
    }

    const active = await idleTrackingRepository.touchIfActive(data.sessionId);
    if (!active) {
      await sessionRepository.revoke(data.sessionId, "user_logout");
      await redisClient.del(refreshKey(token));
      throw AppError.unauthorized(
        "Session expired due to inactivity. Please log in again.",
      );
    }

    const sessionVersion = await sessionVersionRepository.get(data.userId);
    const accessToken = signAccessToken(
      {
        userId: data.userId,
        userType: data.userType,
        name: data.name,
        tenantId: data.tenantId,
      },
      data.sessionId,
      sessionVersion,
    );

    await redisClient.del(refreshKey(token));
    const newRefreshToken = nanoid(32);
    await redisClient.set(
      refreshKey(newRefreshToken),
      JSON.stringify(data),
      "EX",
      REFRESH_EXPIRY_SEC,
    );

    return { accessToken, refreshToken: newRefreshToken };
  }

  /**
   * @description Logout auth
   * @param {string} userId - User id
   * @param {string} accessToken - Access token
   * @param {string} [refreshToken] - Refresh token
   * @param {string} [sessionId] - Session id
   * @returns {Promise<void>} Nothing
   */
  async logout(
    userId: string,
    accessToken: string,
    refreshToken?: string,
    sessionId?: string,
  ): Promise<void> {
    let ttl = JWT_EXPIRY_SEC;

    try {
      const decoded = jwt.decode(accessToken) as {
        exp?: number;
        sessionId?: string;
      } | null;

      if (decoded?.exp) {
        ttl = Math.max(0, decoded.exp - Math.floor(Date.now() / 1000));
      }
      if (!sessionId && decoded?.sessionId) {
        sessionId = decoded.sessionId;
      }
    } catch {
      /* ignore decode errors */
    }

    if (sessionId) {
      await sessionRepository.revoke(sessionId, "user_logout");
    }

    await sessionVersionRepository.bump(userId);
    await redisClient.set(
      blocklistKey(userId),
      "1",
      "EX",
      Math.min(ttl || JWT_EXPIRY_SEC, JWT_EXPIRY_SEC),
    );
    if (refreshToken) {
      await redisClient.del(refreshKey(refreshToken));
    }

    await auditRepository.log({
      action: "logout",
      resource: "user",
      resourceId: userId,
      userId,
      newValue: { sessionId: sessionId ?? null },
    });

    logger.info("user_logged_out", {
      event: "user_logged_out",
      userId,
      sessionId,
      requestId: requestContext.get()?.requestId,
    });
  }

  async _buildTokens(
    userId: string,
    userType: UserType,
    name: string,
    tenantId: string | undefined,
    device?: SessionDeviceMeta,
  ): Promise<AuthTokens> {
    const session = await sessionRepository.create({
      userId,
      deviceLabel: device?.deviceLabel ?? "Unknown device",
      deviceType: device?.deviceType ?? "unknown",
      os: device?.os ?? null,
      browser: device?.browser ?? null,
      ipAddress: device?.ipAddress ?? "0.0.0.0",
      city: device?.city ?? null,
      country: device?.country ?? null,
    });

    await idleTrackingRepository.start(session.id);
    await redisClient.del(blocklistKey(userId));

    const sessionVersion = await sessionVersionRepository.get(userId);
    const accessToken = signAccessToken(
      { userId, userType, name, tenantId },
      session.id,
      sessionVersion,
    );

    const refreshToken = nanoid(32);
    await redisClient.set(
      refreshKey(refreshToken),
      JSON.stringify({
        userId,
        userType,
        name,
        tenantId,
        sessionId: session.id,
      }),
      "EX",
      REFRESH_EXPIRY_SEC,
    );

    const user = await userRepository.findById(userId);

    return {
      accessToken,
      refreshToken,
      user: {
        id: userId,
        firstName: user?.first_name,
        lastName: user?.last_name,
        userType,
        tenantId,
        onboarded: Boolean(user?.first_name),
      },
    };
  }

  /**
   * @description Login auth
   * @param {LoginInput} input - Input
   * @returns The result of login
   */
  async login(
    input: LoginInput,
  ): Promise<
    | AuthTokens
    | { twoFactorRequired: true; challengeToken: string; method: "totp" }
    | { emailOtpRequired: true; method: "email" }
  > {
    const isDev = process.env.NODE_ENV === "development";
    const email = input.email.toLowerCase().trim();
    const user = await userRepository.findByEmail(email);

    if (!user) {
      await bcrypt.compare(input.password, DUMMY_PASSWORD_HASH);
      await auditRepository.log({
        action: "login",
        resource: "user",
        newValue: { outcome: "failed", reason: "unknown_email", email },
      });
      throw AppError.unauthorized("Invalid email or password.");
    }

    const denyLogin = async (
      reason: string,
      error: AppError,
    ): Promise<never> => {
      if (user.tenant_id) {
        await withTransaction((client) =>
          auditEventRepository.record(
            {
              tenantId: user.tenant_id,
              actor: {
                type: "user",
                id: user.id,
                email: user.email,
                name: [user.first_name, user.last_name]
                  .filter(Boolean)
                  .join(" "),
              },
              action: "auth.login_failed",
              targetType: "user",
              targetId: user.id,
              outcome: "denied",
              denialReason: reason,
              requestId: requestContext.get()?.requestId,
            },
            client,
          ),
        );
      } else {
        await auditRepository.log({
          action: "login",
          resource: "user",
          resourceId: user.id,
          userId: user.id,
          newValue: { outcome: "denied", reason },
        });
      }
      throw error;
    };
    if (!(await bcrypt.compare(input.password, user.password_hash))) {
      await denyLogin(
        "incorrect_password",
        AppError.unauthorized("Invalid email or password."),
      );
      throw AppError.unauthorized("Invalid email or password.");
    }

    if (user.status === "suspended") {
      await denyLogin(
        "account_suspended",
        AppError.forbidden("Your account has been suspended. Contact support."),
      );
      throw AppError.forbidden(
        "Your account has been suspended. Contact support.",
      );
    }
    if (user.status === "inactive") {
      await denyLogin(
        "account_inactive",
        AppError.forbidden("Your account is inactive."),
      );
      throw AppError.forbidden("Your account is inactive.");
    }
    if (!user.is_email_verified) {
      await denyLogin(
        "email_not_verified",
        AppError.forbidden("Please verify your email before logging in."),
      );
      throw AppError.forbidden("Please verify your email before logging in.");
    }

    if (user.two_factor_enabled) return this.issueTwoFactorChallenge(user.id);

    const otp = String(randomInt(100_000, 1_000_000));
    await redisClient.set(
      `login-otp:${user.email}`,
      JSON.stringify({ userId: user.id, otpHash: await bcrypt.hash(otp, 10) }),
      "EX",
      10 * 60, // 10 minutes
    );

    if (isDev) {
      logger.info("login_otp_dev_only", {
        event: "login_otp_dev_only",
        email: user.email,
        userId: user.id,
        otp,
      });
    } else {
      void publishNotifyAuthOtp({
        notificationId: uuid(),
        email: user.email,
        otp,
        firstName: user.first_name?.trim() || "there",
      });
    }
    await auditRepository.log({
      action: "login",
      resource: "user",
      resourceId: user.id,
      userId: user.id,
      newValue: { outcome: "email_otp_issued" },
    });

    return {
      emailOtpRequired: true,
      method: "email",
      ...(isDev ? { otp } : {}),
    };
  }

  /**
   * @description Verify login email otp
   * @param {string} email - Email
   * @param {string} code - Code
   * @param {SessionDeviceMeta} [device] - Device
   * @returns {Promise<AuthTokens>} The result of verify login email otp
   */
  async verifyLoginEmailOtp(
    email: string,
    code: string,
    device?: SessionDeviceMeta,
  ): Promise<AuthTokens> {
    const normalizedEmail = email.toLowerCase().trim();
    const key = `login-otp:${normalizedEmail}`;
    const raw = await redisClient.get(key);

    if (!raw) {
      throw AppError.badRequest("Code expired. Please sign in again.");
    }

    let parsed: { userId: string; otpHash: string };
    try {
      parsed = JSON.parse(raw) as { userId: string; otpHash: string };
    } catch {
      await redisClient.del(key);
      throw AppError.badRequest("Code expired. Please sign in again.");
    }

    const { userId, otpHash } = parsed;

    const used = await countAttempt("login-otp", normalizedEmail, 10 * 60);
    if (used > MAX_ATTEMPTS) {
      await redisClient.del(key);
      throw AppError.badRequest("Too many attempts. Please sign in again.");
    }

    if (!(await bcrypt.compare(code, otpHash))) {
      await auditRepository.log({
        action: "login",
        resource: "user",
        resourceId: userId,
        userId,
        newValue: { outcome: "failed", reason: "invalid_email_otp" },
      });
      throw AppError.badRequest("Invalid code.");
    }

    await redisClient.del(key);
    await clearAttempts("login-otp", normalizedEmail);

    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User.");

    if (user.status === "suspended") {
      await auditRepository.log({
        action: "login",
        resource: "user",
        resourceId: user.id,
        userId: user.id,
        newValue: { outcome: "blocked", reason: "suspended" },
      });
      throw AppError.forbidden(
        "Your account has been suspended. Contact support.",
      );
    }

    if (user.status === "inactive") {
      await auditRepository.log({
        action: "login",
        resource: "user",
        resourceId: user.id,
        userId: user.id,
        newValue: { outcome: "blocked", reason: "inactive" },
      });
      throw AppError.forbidden("Your account is inactive.");
    }

    if (!user.is_email_verified) {
      await auditRepository.log({
        action: "login",
        resource: "user",
        resourceId: user.id,
        userId: user.id,
        newValue: { outcome: "blocked", reason: "email_unverified" },
      });
      throw AppError.forbidden("Please verify your email before logging in.");
    }
    await withTransaction(
      async (client) => {
        await userRepository.updateById(
          user.id,
          { last_active_at: new Date() },
          client,
        );

        if (user.tenant_id) {
          await auditEventRepository.record(
            {
              tenantId: user.tenant_id,
              actor: {
                type: "user",
                id: user.id,
                email: user.email,
                name: [user.first_name, user.last_name]
                  .filter(Boolean)
                  .join(" "),
              },
              action: "auth.login_succeeded",
              targetType: "user",
              targetId: user.id,
              outcome: "allowed",
              requestId: requestContext.get()?.requestId,
            },
            client,
          );
        }
      },
      user.tenant_id
        ? { tenantId: user.tenant_id, userId: user.id }
        : { userId: user.id },
    );
    await auditRepository.log({
      action: "login",
      resource: "user",
      resourceId: user.id,
      userId: user.id,
      newValue: { outcome: "success", via: "email_otp" },
    });

    logger.info("user_logged_in_email_otp", {
      event: "user_logged_in_email_otp",
      userId: user.id,
      userType: user.user_type,
      requestId: requestContext.get()?.requestId,
    });

    const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
    return this._buildTokens(
      user.id,
      user.user_type,
      name,
      user.tenant_id ?? undefined,
      device,
    );
  }

  /**
   * @description Verify two factor login
   * @param {string} challengeToken - Challenge token
   * @param {string} code - Code
   * @param {SessionDeviceMeta} [device] - Device
   * @returns {Promise<AuthTokens>} The result of verify two factor login
   */
  async verifyTwoFactorLogin(
    challengeToken: string,
    code: string,
    device?: SessionDeviceMeta,
  ): Promise<AuthTokens> {
    const userId = await redisClient.get(twoFactorChallengeKey(challengeToken));
    if (!userId)
      throw AppError.badRequest(
        "This login challenge has expired. Please log in again.",
      );

    const user = await userRepository.findByIdWithSecrets(userId);
    if (!user) throw AppError.notFound("User.");

    const used = await countAttempt("2fa", challengeToken, TWO_FACTOR_CHALLENGE_TTL_SEC);
    if (used > MAX_ATTEMPTS) {
      await redisClient.del(twoFactorChallengeKey(challengeToken));
      throw AppError.badRequest("Too many attempts. Please log in again.");
    }

    let isValid = false;
    if (user.two_factor_secret) {
      isValid = authenticator.verify({
        token: code,
        secret: user.two_factor_secret,
      });
    }

    let consumedBackupCode = false;
    if (!isValid && user.two_factor_backup_codes?.length) {
      for (const hashed of user.two_factor_backup_codes) {
        if (await bcrypt.compare(code, hashed)) {
          isValid = true;
          consumedBackupCode = true;
          const remaining = user.two_factor_backup_codes.filter(
            (c) => c !== hashed,
          );
          await userRepository.updateById(user.id, {
            two_factor_backup_codes: remaining,
          });
          break;
        }
      }
    }

    if (!isValid) {
      await auditRepository.log({
        action: "login",
        resource: "user",
        resourceId: user.id,
        userId: user.id,
        newValue: { outcome: "failed", reason: "invalid_2fa_code" },
      });
      throw AppError.badRequest("Invalid or expired code.");
    }

    await redisClient.del(twoFactorChallengeKey(challengeToken));
    await withTransaction(async (client) => {
      await userRepository.updateById(
        user.id,
        { last_active_at: new Date() },
        client,
      );
      if (!user.tenant_id) return;
      await auditEventRepository.record(
        {
          tenantId: user.tenant_id,
          actor: {
            type: "user",
            id: user.id,
            email: user.email,
            name: [user.first_name, user.last_name].filter(Boolean).join(" "),
          },
          action: "auth.login_succeeded",
          targetType: "user",
          targetId: user.id,
          outcome: "allowed",
          metadata: { via: consumedBackupCode ? "backup_code" : "totp" },
          requestId: requestContext.get()?.requestId,
        },
        client,
      );
    });
    await auditRepository.log({
      action: "login",
      resource: "user",
      resourceId: user.id,
      userId: user.id,
      newValue: {
        outcome: "success",
        vi: consumedBackupCode ? "backup_code" : "totp",
      },
    });
    logger.info("user_logged_in_2fa", {
      event: "user_logged_in_2fa",
      userId: user.id,
      viaBackupCode: consumedBackupCode,
    });

    const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
    return this._buildTokens(
      user.id,
      user.user_type,
      name,
      user.tenant_id ?? undefined,
      device,
    );
  }

  /**
   * @description Disable two factor
   * @param {string} userId - User id
   * @param {string} password - Password
   * @returns The result of disable two factor
   */
  async disableTwoFactor(userId: string, password: string) {
    const user = await userRepository.findByIdWithSecrets(userId);
    if (!user) throw AppError.notFound("User.");
    if (!(await bcrypt.compare(password, user.password_hash))) {
      throw AppError.unauthorized("Incorrect password.");
    }

    await userRepository.updateById(userId, {
      two_factor_enabled: false,
      two_factor_secret: null,
      two_factor_backup_codes: null,
    });

    await auditRepository.log({
      action: "updated",
      resource: "two_factor_disabled",
      resourceId: userId,
      userId,
    });
    logger.info("two_factor_disabled", {
      event: "two_factor_disabled",
      userId,
    });

    return { message: "Two-factor authentication disabled." };
  }

  /**
   * @description Verify and enable two factor
   * @param {string} userId - User id
   * @param {string} token - Token
   * @returns The result of verify and enable two factor
   */
  async verifyAndEnableTwoFactor(userId: string, token: string) {
    const user = await userRepository.findByIdWithSecrets(userId);
    if (!user) throw AppError.notFound("User.");
    if (!user.two_factor_secret)
      throw AppError.badRequest("Run setup before verifying.");
    if (user.two_factor_enabled)
      throw AppError.conflict("Two-factor authentication is already enabled.");

    const isValid = authenticator.verify({
      token,
      secret: user.two_factor_secret,
    });
    if (!isValid)
      throw AppError.badRequest(
        "Invalid code. Check your authenticator app and try again.",
      );

    const backupCodes = Array.from({ length: 8 }, () => nanoid(10));
    const hashedCodes = await Promise.all(
      backupCodes.map((c) => bcrypt.hash(c, 10)),
    );

    if (user.tenant_id) {
      await withTransaction(async (client) => {
        await userRepository.updateById(
          userId,
          { two_factor_enabled: true, two_factor_backup_codes: hashedCodes },
          client,
        );
        await auditEventRepository.record(
          {
            tenantId: user.tenant_id!,
            actor: {
              type: "user",
              id: userId,
              email: user.email,
              name: [user.first_name, user.last_name].filter(Boolean).join(" "),
            },
            action: "auth.mfa_enabled",
            targetType: "user",
            targetId: userId,
            outcome: "allowed",
            requestId: requestContext.get()?.requestId,
          },
          client,
        );
      });
    } else {
      await userRepository.updateById(userId, {
        two_factor_enabled: true,
        two_factor_backup_codes: hashedCodes,
      });
    }
    await auditRepository.log({
      action: "updated",
      resource: "two_factor_enabled",
      resourceId: userId,
      userId,
    });
    logger.info("two_factor_enabled", { event: "two_factor_enabled", userId });

    return { message: "Two-factor authentication enabled.", backupCodes };
  }

  /**
   * @description Setup two factor
   * @param {string} userId - User id
   * @returns The result of setup two factor
   */
  async setupTwoFactor(userId: string) {
    const user = await userRepository.findByIdWithSecrets(userId);
    if (!user) throw AppError.notFound("User.");
    if (user.two_factor_enabled)
      throw AppError.conflict("Two-factor authentication is already enabled.");

    const secret = authenticator.generateSecret();
    await userRepository.updateById(userId, { two_factor_secret: secret });

    const otpauthUrl = authenticator.keyuri(
      user.email,
      "Bukking Platform",
      secret,
    );
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

    return { secret, qrCodeDataUrl };
  }
  async issueTwoFactorChallenge(
    userId: string,
  ): Promise<TwoFactorChallenge> {
    const challengeToken = nanoid(32);
    await redisClient.set(
      twoFactorChallengeKey(challengeToken),
      userId,
      "EX",
      TWO_FACTOR_CHALLENGE_TTL_SEC,
    );
    await auditRepository.log({
      action: "login",
      resource: "user",
      resourceId: userId,
      userId,
      newValue: { outcome: "2fa_challenge_issued" },
    });
    logger.info("two_factor_challenge_issued", {
      event: "two_factor_challenge_issued",
      userId,
    });
    return { twoFactorRequired: true, challengeToken, method: "totp" };
  }

  /**
   * @description Sign in or sign up with Google
   * @param {string} code - Authorization code
   * @param {string} codeVerifier - PKCE verifier
   * @param {SessionDeviceMeta} [device] - Device
   * @returns {Promise<AuthTokens>} Session tokens
   */
  async loginWithGoogle(
    code: string,
    codeVerifier: string,
    device?: SessionDeviceMeta,
  ): Promise<AuthTokens> {
    const { tokens } = await googleClient.getToken({ code, codeVerifier });
    if (!tokens.id_token)
      throw AppError.badRequest("Google did not return an identity token.");

    const ticket = await googleClient.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    if (!payload?.email || !payload.sub)
      throw AppError.badRequest("Could not read your Google profile.");
    if (!payload.email_verified)
      throw AppError.forbidden("Your Google email is not verified.");

    let user = await userRepository.findByGoogleId(payload.sub);

    if (!user) {
      const existingByEmail = await userRepository.findByEmail(payload.email);

      if (existingByEmail) {
        // Auto-link: Google has already verified this email, safe to
        // attach the Google identity to the existing password account.
        await userRepository.updateById(existingByEmail.id, {
          google_id: payload.sub,
          is_email_verified: true,
        });
        user = { ...existingByEmail, google_id: payload.sub };
      } else {
        // Brand new signup via Google, defaults to guest, matching the
        // same default a plain email signup would get without an
        // explicit host onboarding flow. password_hash is a random,
        // never-revealed value, this account can only ever log in via
        // Google unless a separate "set a password" flow is added later.
        const randomPassword = await bcrypt.hash(nanoid(32), 12);
        let createdId!: string;
        await withTransaction(async (client) => {
          const guest = await accountService.provisionGuest(client, {
            email: payload.email!,
            passwordHash: randomPassword,
            firstName: payload.given_name,
            lastName: payload.family_name,
            googleId: payload.sub,
            reason: "Signed up with Google",
          });
          createdId = guest.id;
        });
        user = await userRepository.findByIdWithSecrets(createdId);
        if (!user)
          throw AppError.internal("User creation failed unexpectedly.");
      }
    }

    if (user.status === "suspended")
      throw AppError.forbidden(
        "Your account has been suspended. Contact support.",
      );
    if (user.status === "inactive")
      throw AppError.forbidden("Your account is inactive.");

    await userRepository.updateById(user.id, { last_active_at: new Date() });
    await auditRepository.log({
      action: "login",
      resource: "user",
      resourceId: user.id,
      userId: user.id,
      newValue: { via: "google_oauth" },
    });
    logger.info("user_logged_in_google", {
      event: "user_logged_in_google",
      userId: user.id,
    });

    const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
    return this._buildTokens(
      user.id,
      user.user_type,
      name,
      user.tenant_id ?? undefined,
      device,
    );
  }
}

export const authService = instrumentService(new AuthService(), measureAuthOp, {
  refreshToken: "refresh_token",
  logout: "logout",
  login: "login",
  verifyLoginEmailOtp: "verify_email_otp",
  verifyTwoFactorLogin: "verify_totp",
  loginWithGoogle: "login_google",
  disableTwoFactor: "disable_2fa",
});
