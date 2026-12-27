import bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { v4 as uuid } from "uuid";
import { withTransaction } from "@booking/shared";
import { userRepository } from "./auth.repository";
import { profileRepository } from "../profile/profile.repository";
import { tenantRepository } from "../tenant/tenant.repository";
import { auditRepository } from "../audit/audit.repository";
import { sessionVersionRepository } from "./sessionVersion.repository";
import {
  publishNotifyAuthOtp,
  publishNotifyAuthRegistered,
} from "../../messaging/publisher";
import { AppError } from "../../utils/AppError";
import logger from "../../utils/logger";
import { requestContext } from "../../context/requestContext";
import { instrumentService } from "../../utils/instrumentService";
import { measureAuthOp } from "../../utils/metrics";
import { authService } from "./auth.service";
import { accountService } from "./account.service";
import { issueAuthCode, verifyAuthCode } from "./authCode";
import type {
  AuthTokens,
  BecomeHostDto,
  ProfileDto,
  RequestCodeDto,
  SessionDeviceMeta,
  TwoFactorChallenge,
} from "./auth.dto";

export class OnboardingService {
  /**
   * Always resolves the same way, whether or not the email has an account or
   * the request was throttled, so the endpoint cannot be used to probe emails.
   */
  async requestCode(input: RequestCodeDto): Promise<void> {
    const email = input.email.toLowerCase().trim();
    const code = await issueAuthCode(email);
    if (!code) return;

    if (process.env.NODE_ENV === "development") {
      logger.info("auth_code_dev_only", { event: "auth_code_dev_only", email, code });
      return;
    }
    publishNotifyAuthOtp({
      notificationId: uuid(),
      email,
      firstName: "there",
      otp: code,
    });
  }

  /** Signs in with an emailed code, creating a guest account on first use. */
  async verifyCode(
    emailInput: string,
    code: string,
    device?: SessionDeviceMeta,
  ): Promise<AuthTokens | TwoFactorChallenge> {
    const email = emailInput.toLowerCase().trim();
    await verifyAuthCode(email, code);

    let user = await userRepository.findByEmail(email);

    if (!user) {
      const passwordHash = await bcrypt.hash(nanoid(32), 12);
      let userId!: string;
      await withTransaction(async (client) => {
        const guest = await accountService.provisionGuest(client, {
          email,
          passwordHash,
          reason: "Signed up with email code",
        });
        userId = guest.id;
      });
      await auditRepository.log({
        action: "created",
        resource: "user",
        resourceId: userId,
        userId,
      });
      publishNotifyAuthRegistered({
        notificationId: uuid(),
        email,
        firstName: "there",
        lastName: "",
        userType: "guest",
      });
      user = await userRepository.findByIdWithSecrets(userId);
      if (!user) throw AppError.internal("User creation failed unexpectedly.");
    } else {
      if (user.status === "suspended")
        throw AppError.forbidden(
          "Your account has been suspended. Contact support.",
        );
      if (user.status === "inactive")
        throw AppError.forbidden("Your account is inactive.");
      if (!user.is_email_verified) {
        await userRepository.updateById(user.id, { is_email_verified: true });
      }
    }

    if (user.two_factor_enabled) return authService.issueTwoFactorChallenge(user.id);

    await userRepository.updateById(user.id, { last_active_at: new Date() });
    await auditRepository.log({
      action: "login",
      resource: "user",
      resourceId: user.id,
      userId: user.id,
      newValue: { outcome: "success", via: "email_code" },
    });
    logger.info("user_logged_in_email_code", {
      event: "user_logged_in_email_code",
      userId: user.id,
      requestId: requestContext.get()?.requestId,
    });

    const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
    return authService._buildTokens(
      user.id,
      user.user_type,
      name,
      user.tenant_id ?? undefined,
      device,
    );
  }

  /**
   * @description Save the name and role shown across every workspace
   * @param {string} userId - Signed in user
   * @param {ProfileDto} dto - Validated request data
   * @returns The saved profile
   * @throws {AppError} notFound
   */
  async completeProfile(userId: string, dto: ProfileDto) {
    const [firstName, ...rest] = dto.name.split(/\s+/);
    const lastName = rest.join(" ");
    const user = await userRepository.updateById(userId, {
      first_name: firstName,
      last_name: lastName,
    });
    if (!user) throw AppError.notFound("User.");
    await profileRepository.update(userId, {
      display_name: dto.name,
      job_title: dto.jobTitle,
    });
    return { id: userId, firstName, lastName, jobTitle: dto.jobTitle, onboarded: true };
  }

  /** Upgrades the signed in guest to a host admin and re-issues tokens. */
  async becomeHost(
    userId: string,
    input: BecomeHostDto,
    device?: SessionDeviceMeta,
  ): Promise<AuthTokens> {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User.");
    if (user.user_type !== "guest") {
      throw AppError.conflict("This account already has a workspace.");
    }
    if (
      (await tenantRepository.slugExists(input.tenantSlug)) ||
      (await tenantRepository.findBySubdomain(input.tenantSlug))
    ) {
      throw AppError.conflict(
        "This business URL is already taken. Please choose another.",
      );
    }

    let tenantId!: string;
    await withTransaction(async (client) => {
      const promoted = await userRepository.promoteGuestToHost(userId, client);
      if (!promoted) {
        throw AppError.conflict("This account already has a workspace.");
      }
      tenantId = await accountService.provisionTenant(client, {
        userId,
        email: user.email,
        ownerName: [user.first_name, user.last_name].filter(Boolean).join(" "),
        tenantName: input.tenantName,
        tenantSlug: input.tenantSlug,
        companySize: input.companySize,
        reason: "Upgraded from guest",
      });
    });

    // Other sessions still carry a guest token, so drop them.
    await sessionVersionRepository.bump(userId);
    await auditRepository.log({
      action: "created",
      resource: "tenant",
      resourceId: tenantId,
      userId,
    });
    publishNotifyAuthRegistered({
      notificationId: uuid(),
      email: user.email,
      firstName: user.first_name || "there",
      lastName: user.last_name ?? "",
      tenantName: input.tenantName,
      tenantSlug: input.tenantSlug,
      userType: "host:admin",
    });
    logger.info("host_workspace_created", {
      event: "host_workspace_created",
      userId,
      tenantId,
      requestId: requestContext.get()?.requestId,
    });

    const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
    return authService._buildTokens(userId, "host:admin", name, tenantId, device);
  }
}

export const onboardingService = instrumentService(new OnboardingService(), measureAuthOp, {
  requestCode: "request_code",
  verifyCode: "verify_code",
  becomeHost: "become_host",
});
