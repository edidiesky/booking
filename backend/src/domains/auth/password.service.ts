import bcrypt from "bcryptjs";
import { nanoid } from "nanoid";
import { v4 as uuid } from "uuid";
import { withTransaction } from "@booking/shared";
import redisClient from "../../config/redis";
import { userRepository } from "./auth.repository";
import { auditRepository } from "../audit/audit.repository";
import { auditEventRepository } from "../audit/auditEvent.repository";
import { publishNotifyAuthPasswordRequestResetPayload } from "../../messaging/publisher";
import { AppError } from "../../utils/AppError";
import logger from "../../utils/logger";
import { requestContext } from "../../context/requestContext";
import { instrumentService } from "../../utils/instrumentService";
import { measureAuthOp } from "../../utils/metrics";
import { JWT_EXPIRY_SEC, blocklistKey } from "./auth.service";
import type { ChangePasswordDto, ResetPasswordDto } from "./auth.dto";

const PASSWORD_RESET_TTL_SEC = 15 * 60;
const passwordResetKey = (token: string) => `password-reset:${token}`;

export class PasswordService {
  /**
   * @description Change password
   * @param {string} userId - User id
   * @param dto - Validated request data
   * @returns The result of change password
   */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const { currentPassword, newPassword } = dto;

    const user = await userRepository.findByIdWithSecrets(userId);
    if (!user) throw AppError.notFound("User.");
    if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
      throw AppError.unauthorized("Current password is incorrect.");
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    await userRepository.updatePasswordHash(userId, newHash);

    await auditRepository.log({
      action: "updated",
      resource: "password",
      resourceId: userId,
      userId,
    });

    logger.info("password_changed", { event: "password_changed", userId });
    return { message: "Password changed." };
  }

  /**
   * @description request password reset
   * @param {string} email - Email
   * @returns The result of request password reset
   */
  async requestPasswordReset(email: string) {
    const user = await userRepository.findByEmail(email);
    if (!user) {
      logger.info("password_reset_requested_unknown_email", {
        event: "password_reset_requested_unknown_email",
      });
      return {
        message: "If that email is registered, a reset link has been sent.",
      };
    }
    const token = nanoid(32);
    await redisClient.set(
      passwordResetKey(token),
      user.id,
      "EX",
      PASSWORD_RESET_TTL_SEC,
    );
    // authPasswordRequestResetTemplate

    const resetUrl = `${process.env.WEB_ORIGIN}/reset-password/${token}`;
    void Promise.allSettled([
      publishNotifyAuthPasswordRequestResetPayload({
        notificationId: uuid(),
        email: user.email,
        firstName: user.first_name,
        resetUrl,
      }),
    ]);

    logger.info("password_reset_requested", {
      event: "password_reset_requested",
      userId: user.id,
    });
    return {
      message: "If that email is registered, a reset link has been sent.",
    };
  }

  /**
   * @description Confirm password reset
   * @param dto - Validated request data
   * @returns The result of confirm password reset
   */
  async confirmPasswordReset(dto: ResetPasswordDto) {
    const { token, password } = dto;

    const userId = await redisClient.get(passwordResetKey(token));
    if (!userId)
      throw AppError.badRequest("This reset link is invalid or has expired.");

    const user = await userRepository.findById(userId);
    const newHash = await bcrypt.hash(password, 12);
    if (user?.tenant_id) {
      // Guest users have no tenant_id, same structural limit as every
      // other audit call site in this file, guarded rather than
      // silently attempted and failing the NOT NULL constraint.
      await withTransaction(async (client) => {
        await userRepository.updatePasswordHash(userId, newHash, client);
        await auditEventRepository.record(
          {
            tenantId: user.tenant_id!,
            actor: {
              type: "user",
              id: userId,
              email: user.email,
              name: [user.first_name, user.last_name].filter(Boolean).join(" "),
            },
            action: "auth.password_reset_confirmed",
            targetType: "user",
            targetId: userId,
            outcome: "allowed",
            requestId: requestContext.get()?.requestId,
          },
          client,
        );
      });
    } else {
      await userRepository.updatePasswordHash(userId, newHash);
    }
    await redisClient.del(passwordResetKey(token));

    await redisClient.set(blocklistKey(userId), "1", "EX", JWT_EXPIRY_SEC);

    await auditRepository.log({
      action: "updated",
      resource: "password_reset",
      resourceId: userId,
      userId,
    });

    logger.info("password_reset_confirmed", {
      event: "password_reset_confirmed",
      userId,
    });
    return {
      message: "Password reset. You can now sign in with your new password.",
    };
  }
}

export const passwordService = instrumentService(new PasswordService(), measureAuthOp, {
  changePassword: "change_password",
  requestPasswordReset: "request_password_reset",
  confirmPasswordReset: "confirm_password_reset",
});
