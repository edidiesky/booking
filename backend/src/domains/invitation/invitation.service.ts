import crypto from "crypto";
import bcrypt from "bcryptjs";
import { withTransaction, AppError } from "@booking/shared";
import redisClient from "../../config/redis";
import { invitationRepository } from "./invitation.repository";
import { roleRepository } from "../role/role.repository";
import { tenantRepository } from "../tenant/tenant.repository";
import { userRepository } from "../auth/auth.repository";
import { profileRepository } from "../profile/profile.repository";
import { auditRepository } from "../audit/audit.repository";
import { authService } from "../auth/auth.service";
import type { AuthTokens } from "../auth/auth.dto";
import { requestContext } from "../../context/requestContext";
import logger from "../../utils/logger";
import { v4 } from "uuid";
import { publishNotifyInvitation } from "../../messaging/publisher";
import { auditEventRepository } from "../audit/auditEvent.repository";
import { userRoleRepository } from "../user-role/user-role.repository";
import { UserType } from "../../types";
import type { InviteState } from "./invitation.dto";

const INVITE_TTL_SEC = 24 * 60 * 60; // 24h
const MAX_ATTEMPTS = 5;

function inviteKey(email: string): string {
  return `invite:${email.toLowerCase().trim()}`;
}

function generateCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function ctx() {
  return requestContext.get() ?? {};
}

export class InvitationService {
  /**
   * @description Create invitation
   * @param {string} tenantId - Tenant id
   * @param {string} invitedBy - Invited by
   * @param {unknown} body - Body
   * @returns The result of create
   */
  async create(tenantId: string, invitedBy: string, body: unknown) {
    const { email, roleId } = body as { email?: string; roleId?: string };
    if (!email?.trim()) throw AppError.badRequest("Email is required.");
    if (!roleId) {
      throw AppError.badRequest(
        "A role is required; an invite grants a specific role, not a choice of one.",
      );
    }

    const role = await roleRepository.findById(roleId);
    if (!role || (role.tenant_id !== null && role.tenant_id !== tenantId)) {
      throw AppError.badRequest("Invalid role for this tenant.");
    }

    const tenant = await tenantRepository.findById(tenantId);
    if (!tenant) throw AppError.notFound("Tenant.");

    const normalizedEmail = email.toLowerCase().trim();
    const key = inviteKey(normalizedEmail);

    if (await redisClient.get(key)) {
      throw AppError.conflict(
        "An invitation to this email is already pending.",
      );
    }

    const existingPending =
      await invitationRepository.findPendingByTenantAndEmail(
        tenantId,
        normalizedEmail,
      );
    if (existingPending) {
      throw AppError.conflict(
        "An invitation to this email is already pending.",
      );
    }

    // Optional: block if user already exists on platform
    // const existingUser = await userRepository.findByEmail(normalizedEmail);
    // if (existingUser) throw AppError.conflict("An account with this email already exists.");

    const code = generateCode();
    const codeHash = await bcrypt.hash(code, 10);
    const expiresAt = new Date(Date.now() + INVITE_TTL_SEC * 1000);

    const state = {
      codeHash,
      tenantId,
      roleId,
      invitedBy,
      attempts: 0,
    };

    await redisClient.set(key, JSON.stringify(state), "EX", INVITE_TTL_SEC);
    await invitationRepository.create({
      tenantId,
      roleId,
      email: normalizedEmail,
      codeHash,
      invitedBy,
      expiresAt,
    });

    const notificationId = v4();
    const frontendBase = (
      process.env.FRONTEND_URL ||
      process.env.APP_URL ||
      "http://localhost:5173"
    ).replace(/\/$/, "");

    const signupUrl =
      `${frontendBase}/accept-invite` +
      `?email=${encodeURIComponent(normalizedEmail)}` +
      `&code=${encodeURIComponent(code)}`;

    publishNotifyInvitation({
      notificationId,
      email: normalizedEmail,
      tenantId,
      tenantName: tenant.name,
      roleName: role.name,
      code,
      iconUrl: process.env.EMAIL_ICON_INVITATION,
      signupUrl,
    });

    const invitePayload = {
      tenantId,
      actor: { type: "user" as const, id: invitedBy },
      action: "invitation.created",
      targetType: "invitation",
      targetId: normalizedEmail,
      metadata: { roleId, email: normalizedEmail },
      outcome: "allowed" as const,
      requestId: requestContext.get()?.requestId,
    };
    const existingClient = requestContext.get()?.dbClient;
    if (existingClient)
      await auditEventRepository.record(invitePayload, existingClient);
    else
      await withTransaction((c) =>
        auditEventRepository.record(invitePayload, c),
      );

    await auditRepository.log({
      action: "created",
      resource: "invitation",
      resourceId: normalizedEmail,
      tenantId,
      userId: invitedBy,
      newValue: { roleId, email: normalizedEmail },
    });

    logger.info("invitation_created", {
      event: "invitation_created",
      tenantId,
      roleId,
      email: normalizedEmail,
      notificationId,
      ...ctx(),
    });

    return { message: "Invitation sent.", expiresInSeconds: INVITE_TTL_SEC };
  }

  /**
   * @description Accept invitation
   * @param {unknown} body - Body
   * @returns {Promise<AuthTokens>} The result of accept
   */
  async accept(body: unknown): Promise<AuthTokens> {
    const { email, code, firstName, lastName, phone, password } = body as {
      email?: string;
      code?: string;
      firstName?: string;
      lastName?: string;
      phone?: string;
      password?: string;
    };
    if (!email?.trim() || !code?.trim())
      throw AppError.badRequest("Email and invitation code are required.");
    if (!firstName?.trim() || !lastName?.trim())
      throw AppError.badRequest("First and last name are required.");

    const normalizedEmail = email.toLowerCase().trim();
    const key = inviteKey(normalizedEmail);
    const raw = await redisClient.get(key);
    if (!raw)
      throw AppError.badRequest(
        "No pending invitation for this email, ask for a new one.",
      );

    const state = JSON.parse(raw) as InviteState;
    if (state.attempts >= MAX_ATTEMPTS) {
      await redisClient.del(key);
      throw AppError.tooManyRequests(
        "Too many incorrect attempts, ask for a new invitation.",
      );
    }

    const valid = await bcrypt.compare(code, state.codeHash);
    if (!valid) {
      const ttl = await redisClient.ttl(key);
      await redisClient.set(
        key,
        JSON.stringify({ ...state, attempts: state.attempts + 1 }),
        "EX",
        ttl > 0 ? ttl : INVITE_TTL_SEC,
      );
      throw AppError.unauthorized("Incorrect invitation code.");
    }
    const role = await roleRepository.findById(state.roleId);
    if (!role) throw AppError.badRequest("Invitation role is no longer valid.");

    const userType = role.slug as UserType;
    let userId!: string;

    await withTransaction(async (client) => {
      // A person already having a guest account and being invited to
      // join a host team as staff is a real case, link the existing
      // account rather than error or create a duplicate.
      const existing = await userRepository.findByEmail(
        normalizedEmail,
        client,
      );

      if (existing) {
        userId = existing.id;
      } else {
        if (!password || password.length < 8)
          throw AppError.badRequest("Password must be at least 8 characters.");
        const passwordHash = await bcrypt.hash(password, 12);
        const user = await userRepository.create(
          {
            email: normalizedEmail,
            passwordHash,
            userType,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            phone,
            tenantId: state.tenantId,
          },
          client,
        );
        userId = user.id;
        await userRoleRepository.assign(
          {
            userId,
            tenantId: state.tenantId,
            roleId: state.roleId,
            assignedBy: state.invitedBy,
            reason: "Accepted team invitation",
          },
          client,
        );
        await profileRepository.create(
          { userId, displayName: `${firstName} ${lastName}`.trim() },
          client,
        );
      }
      await auditEventRepository.record(
        {
          tenantId: state.tenantId,
          actor: {
            type: "user",
            id: userId,
            email: normalizedEmail,
            name: `${firstName} ${lastName}`.trim(),
          },
          action: "invitation.accepted",
          targetType: "invitation",
          targetId: normalizedEmail,
          metadata: { roleId: state.roleId, invitedBy: state.invitedBy },
          outcome: "allowed",
          requestId: requestContext.get()?.requestId,
        },
        client,
      );
    });

    await redisClient.del(key);
    await invitationRepository.markAccepted(
      state.tenantId,
      normalizedEmail,
      userId,
    );
    await auditRepository.log({
      action: "updated",
      resource: "invitation_accepted",
      tenantId: state.tenantId,
      userId,
    });
    logger.info("invitation_accepted", {
      event: "invitation_accepted",
      tenantId: state.tenantId,
      userId,
    });

    return authService._buildTokens(
      userId,
      userType,
      `${firstName} ${lastName}`.trim(),
      state.tenantId,
    );
  }

  /**
   * @description List invitations
   * @param {string} tenantId - Tenant id
   * @returns The result of list
   */
  async list(tenantId: string) {
    return invitationRepository.listByTenant(tenantId);
  }

  /**
   * @description Revoke invitation
   * @param {string} tenantId - Tenant id
   * @param {string} email - Email
   * @param {string} revokedBy - Revoked by
   * @returns {Promise<void>} Nothing
   */
  async revoke(
    tenantId: string,
    email: string,
    revokedBy: string,
  ): Promise<void> {
    const key = inviteKey(email);
    const raw = await redisClient.get(key);
    if (raw) {
      const state = JSON.parse(raw) as InviteState;
      if (state.tenantId !== tenantId)
        throw AppError.forbidden(
          "This invitation does not belong to your tenant.",
        );
      await redisClient.del(key);
    }
    await invitationRepository.markRevoked(tenantId, email);
    await auditRepository.log({
      action: "updated",
      resource: "invitation_revoked",
      tenantId,
      userId: revokedBy,
    });
  }
}

export const invitationService = new InvitationService();
