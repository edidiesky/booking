import bcrypt from "bcryptjs";
import crypto from "crypto";
import Joi from "joi";
import { userRepository } from "../auth/auth.repository";
import { getDispatcher } from "../../infra/providers/notification.dispatcher";
import redisClient from "../../config/redis";
import { AppError } from "../../utils/AppError";
import logger from "../../utils/logger";
import { requestContext } from "../../context/requestContext";
import { withTransaction } from "@booking/shared";
import { auditEventRepository } from "../audit/auditEvent.repository";
import { v4 } from "uuid";
import { publishNotifyAuthOtp } from "../../messaging/publisher";
import { setPinSchema, changePinSchema, resetPinSchema, verifyOtpSchema } from "./security.validator";

const OTP_TTL_SEC = 10 * 60;
const MAX_OTP_ATTEMPTS = 5;

function ctx() {
  return requestContext.get() ?? {};
}

function otpKey(userId: string, purpose: string): string {
  return `otp:${userId}:${purpose}`;
}

function generateOtp(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export class SecurityService {
  /**
   * @description Get status
   * @param {string} userId - User id
   * @returns The result of get status
   */
  async getStatus(userId: string) {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User.");
    return {
      isEmailVerified: user.is_email_verified,
      isPhoneVerified: user.is_phone_verified,
      twoFactorEnabled: user.two_factor_enabled,
      loginWithPinEnabled: user.login_with_pin_enabled,
      countryCode: user.country_code ?? null,
      hasPin:
        (await userRepository.findByIdWithSecrets(userId))?.pin_hash != null,
    };
  }

  /**
   * @description First-time PIN setup, no existing PIN required.
   * @param {string} userId - User id
   * @param {unknown} body - Body
   * @returns The result of set pin
   */
  async setPin(userId: string, body: unknown) {
    const { error, value } = setPinSchema.validate(body);
    if (error) throw AppError.badRequest(error.details[0].message);
    const { pin } = value as { pin: string };

    const user = await userRepository.findByIdWithSecrets(userId);
    if (!user) throw AppError.notFound("User.");
    if (user.pin_hash)
      throw AppError.badRequest("PIN already set, use change-pin instead.");

    const pinHash = await bcrypt.hash(pin, 10);
    await withTransaction(async (client) => {
      await userRepository.updateById(userId, { pin_hash: pinHash }, client);
      await auditEventRepository.record(
        {
          tenantId: user.tenant_id!,
          actor: { type: "user", id: userId, email: user.email },
          action: "auth.pin_set",
          targetType: "user",
          targetId: userId,
          outcome: "allowed",
          requestId: requestContext.get()?.requestId,
        },
        client,
      );
    });

    logger.info("pin_set", { event: "pin_set", userId, ...ctx() });
    return { message: "PIN set." };
  }

  /**
   * @description Requires the current PIN, matches "Change Rise PIN" in the reference.
   * @param {string} userId - User id
   * @param {unknown} body - Body
   * @returns The result of change pin
   */
  async changePin(userId: string, body: unknown) {
    const { error, value } = changePinSchema.validate(body);
    if (error) throw AppError.badRequest(error.details[0].message);
    const { currentPin, newPin } = value as {
      currentPin: string;
      newPin: string;
    };

    const user = await userRepository.findByIdWithSecrets(userId);
    if (!user?.pin_hash) throw AppError.badRequest("No PIN set yet.");
    if (!(await bcrypt.compare(currentPin, user.pin_hash))) {
      throw AppError.unauthorized("Current PIN is incorrect.");
    }

    const pinHash = await bcrypt.hash(newPin, 10);
    await withTransaction(async (client) => {
      await userRepository.updateById(userId, { pin_hash: pinHash }, client);
      await auditEventRepository.record(
        {
          tenantId: user.tenant_id!,
          actor: { type: "user", id: userId, email: user.email },
          action: "auth.pin_changed",
          targetType: "user",
          targetId: userId,
          outcome: "allowed",
          requestId: requestContext.get()?.requestId,
        },
        client,
      );
    });

    logger.info("pin_changed", { event: "pin_changed", userId, ...ctx() });
    return { message: "PIN changed." };
  }

  /**
   * @description Password-gated reset
   * @param {string} userId - User id
   * @param {unknown} body - Body
   * @returns The result of reset pin
   */
  async resetPin(userId: string, body: unknown) {
    const { error, value } = resetPinSchema.validate(body);
    if (error) throw AppError.badRequest(error.details[0].message);
    const { password, newPin } = value as { password: string; newPin: string };

    const user = await userRepository.findByIdWithSecrets(userId);
    if (!user) throw AppError.notFound("User.");
    if (!(await bcrypt.compare(password, user.password_hash))) {
      throw AppError.unauthorized("Incorrect password.");
    }

    const pinHash = await bcrypt.hash(newPin, 10);
    await withTransaction(async (client) => {
      await userRepository.updateById(userId, { pin_hash: pinHash }, client);
      await auditEventRepository.record(
        {
          tenantId: user.tenant_id!,
          actor: { type: "user", id: userId, email: user.email },
          action: "auth.pin_reset",
          targetType: "user",
          targetId: userId,
          outcome: "allowed",
          requestId: requestContext.get()?.requestId,
        },
        client,
      );
    });

    logger.info("pin_reset", { event: "pin_reset", userId, ...ctx() });
    return { message: "PIN reset." };
  }

  /**
   * @description Verify pin
   * @param {string} userId - User id
   * @param {string} pin - Pin
   * @returns {Promise<boolean>} The result of verify pin
   */
  async verifyPin(userId: string, pin: string): Promise<boolean> {
    const user = await userRepository.findByIdWithSecrets(userId);
    if (!user?.pin_hash) return false;
    return bcrypt.compare(pin, user.pin_hash);
  }

  /**
   * @description Request otp
   * @param {string} userId - User id
   * @param {| "email_verify" | "phone_verify" | "two_factor_disable"} purpose - Purpose
   * @returns The result of request otp
   */
  async requestOtp(
    userId: string,
    purpose:
      | "email_verify"
      | "phone_verify"
      | "two_factor_disable",
  ) {
    const user = await userRepository.findByIdWithSecrets(userId);
    if (!user) throw AppError.notFound("User.");

    if (
      (purpose === "phone_verify" || purpose === "two_factor_disable") &&
      !user.phone
    ) {
      throw AppError.badRequest("No phone number on file.");
    }

    const code = generateOtp();
    const codeHash = await bcrypt.hash(code, 10);

    await redisClient.set(
      otpKey(userId, purpose),
      JSON.stringify({ codeHash, attempts: 0 }),
      "EX",
      OTP_TTL_SEC,
    );

    const firstName =
      user.first_name?.trim() || user.email.split("@")[0] || "there";

    if (purpose === "phone_verify" && user.phone) {
      const dispatcher = getDispatcher();
      await dispatcher.sendSms(
        user.phone,
        `Your verification code is ${code}. It expires in 10 minutes. Do not share this code with anyone.`,
      );
    } else {
      publishNotifyAuthOtp({
        notificationId: v4(),
        email: user.email,
        firstName,
        otp: code,
        purpose,
        expiresMinutes: Math.floor(OTP_TTL_SEC / 60),
      });
    }

    logger.info("otp_requested", {
      event: "otp_requested",
      userId,
      purpose,
      ...ctx(),
    });
    return {
      message: "Verification code sent.",
      expiresInSeconds: OTP_TTL_SEC,
    };
  }

  /**
   * @description Verify otp
   * @param {string} userId - User id
   * @param {string} purpose - Purpose
   * @param {unknown} body - Body
   * @returns The result of verify otp
   */
  async verifyOtp(userId: string, purpose: string, body: unknown) {
    const { error, value } = verifyOtpSchema.validate(body);
    if (error) throw AppError.badRequest(error.details[0].message);
    const { code } = value as { code: string };

    const key = otpKey(userId, purpose);
    const raw = await redisClient.get(key);
    if (!raw) {
      throw AppError.badRequest(
        "No pending verification for this action, request a new code.",
      );
    }

    const { codeHash, attempts } = JSON.parse(raw) as {
      codeHash: string;
      attempts: number;
    };
    if (attempts >= MAX_OTP_ATTEMPTS) {
      await redisClient.del(key);
      throw AppError.tooManyRequests(
        "Too many incorrect attempts, request a new code.",
      );
    }

    const valid = await bcrypt.compare(code, codeHash);
    if (!valid) {
      // Preserve remaining TTL while bumping the attempt count, don't
      // reset the expiry just because someone guessed wrong.
      const ttl = await redisClient.ttl(key);
      await redisClient.set(
        key,
        JSON.stringify({ codeHash, attempts: attempts + 1 }),
        "EX",
        ttl > 0 ? ttl : OTP_TTL_SEC,
      );
      throw AppError.unauthorized("Incorrect verification code.");
    }

    await redisClient.del(key);

    const actionByPurpose: Record<string, string> = {
      email_verify: "auth.email_verified",
      phone_verify: "auth.phone_verified",
      two_factor_disable: "auth.mfa_disabled",
    };

    const user = await userRepository.findByIdWithSecrets(userId);
    if (!user) throw AppError.notFound("User.");

    const applyUpdate = async (client?: import("pg").PoolClient) => {
      switch (purpose) {
        case "email_verify":
          await userRepository.updateById(
            userId,
            { is_email_verified: true },
            client,
          );
          break;
        case "phone_verify":
          await userRepository.updateById(
            userId,
            { is_phone_verified: true },
            client,
          );
          break;
        case "two_factor_disable":
          await userRepository.updateById(
            userId,
            { two_factor_enabled: false },
            client,
          );
          break;
        default:
          throw AppError.badRequest("Unknown verification purpose.");
      }
    };

    if (user.tenant_id) {
      await withTransaction(async (client) => {
        await applyUpdate(client);
        await auditEventRepository.record(
          {
            tenantId: user.tenant_id!,
            actor: { type: "user", id: userId, email: user.email },
            action: actionByPurpose[purpose] ?? `auth.verified_${purpose}`,
            targetType: "user",
            targetId: userId,
            outcome: "allowed",
            requestId: requestContext.get()?.requestId,
          },
          client,
        );
      });
    } else {
      await applyUpdate();
    }

    logger.info("otp_verified", {
      event: "otp_verified",
      userId,
      purpose,
      ...ctx(),
    });
    return { message: "Verified." };
  }

  /**
   * @description Stores the preference only.
   * @param {string} userId - User id
   * @param {boolean} enabled - Enabled
   * @returns The result of set login with pin
   */
  async setLoginWithPin(userId: string, enabled: boolean) {
    const user = await userRepository.findByIdWithSecrets(userId);
    if (!user) throw AppError.notFound("User.");
    if (enabled && !user.pin_hash) {
      throw AppError.badRequest(
        "Set a transaction PIN before enabling PIN login.",
      );
    }
    await userRepository.updateById(userId, {
      login_with_pin_enabled: enabled,
    });
    logger.info("login_with_pin_toggled", {
      event: "login_with_pin_toggled",
      userId,
      enabled,
      ...ctx(),
    });
    return { message: enabled ? "PIN login enabled." : "PIN login disabled." };
  }

  /**
   * @description Set country
   * @param {string} userId - User id
   * @param {unknown} body - Body
   * @returns The result of set country
   */
  async setCountry(userId: string, body: unknown) {
    const schema = Joi.object({
      countryCode: Joi.string().length(2).uppercase().required(),
    });
    const { error, value } = schema.validate(body);
    if (error) throw AppError.badRequest(error.details[0].message);
    const { countryCode } = value as { countryCode: string };

    await userRepository.updateById(userId, { country_code: countryCode });
    logger.info("country_changed", {
      event: "country_changed",
      userId,
      countryCode,
      ...ctx(),
    });
    return { message: "Location updated." };
  }
}

export const securityService = new SecurityService();
