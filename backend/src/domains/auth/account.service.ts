import type { PoolClient } from "pg";
import { userRepository } from "./auth.repository";
import { profileRepository } from "../profile/profile.repository";
import { tenantRepository } from "../tenant/tenant.repository";
import { tenantService } from "../tenant/tenant.service";
import { roleRepository } from "../role/role.repository";
import { userRoleRepository } from "../user-role/user-role.repository";
import { auditEventRepository } from "../audit/auditEvent.repository";
import { requestContext } from "../../context/requestContext";
import { AppError } from "../../utils/AppError";
import type { CompanySize } from "./auth.dto";

export class AccountService {
  /**
   * @description Create an active, verified guest with a profile and role
   * @returns The new user id and display name
   * @throws {AppError} internal
   */
  async provisionGuest(
    client: PoolClient,
    input: {
      email: string;
      passwordHash: string;
      firstName?: string;
      lastName?: string;
      phone?: string;
      googleId?: string;
      reason: string;
    },
  ): Promise<{ id: string; name: string }> {
    const user = await userRepository.create(
      {
        email: input.email,
        passwordHash: input.passwordHash,
        userType: "guest",
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone,
      },
      client,
    );
    await userRepository.updateById(
      user.id,
      {
        status: "active",
        is_email_verified: true,
        google_id: input.googleId,
      },
      client,
    );
    const name = [input.firstName, input.lastName].filter(Boolean).join(" ");
    await profileRepository.create(
      { userId: user.id, displayName: name || undefined },
      client,
    );
    const guestRole = await roleRepository.findBySlug("guest");
    if (!guestRole) {
      throw AppError.internal(
        "guest system role is not seeded. Registration cannot proceed.",
      );
    }
    await userRoleRepository.assign(
      {
        userId: user.id,
        tenantId: null,
        roleId: guestRole.id,
        assignedBy: user.id,
        reason: input.reason,
      },
      client,
    );
    return { id: user.id, name };
  }

  /** Creates the tenant, claims its subdomain and makes the user its admin. */
  async provisionTenant(
    client: PoolClient,
    input: {
      userId: string;
      email: string;
      ownerName: string;
      tenantName: string;
      tenantSlug: string;
      companySize?: CompanySize;
      reason: string;
    },
  ): Promise<string> {
    const tenant = await tenantRepository.create(
      {
        slug: input.tenantSlug,
        name: input.tenantName,
        ownerUserId: input.userId,
        companySize: input.companySize,
      },
      client,
    );
    await userRepository.updateById(
      input.userId,
      { tenant_id: tenant.id },
      client,
    );
    const hostRole = await roleRepository.findBySlug("host:admin");
    if (!hostRole) {
      throw AppError.internal(
        "host:admin system role is not seeded. Registration cannot proceed.",
      );
    }
    const subdomain = await tenantService.resolveAndClaimSubdomain(
      tenant.id,
      input.tenantSlug,
      client,
    );
    await userRoleRepository.assign(
      {
        userId: input.userId,
        tenantId: tenant.id,
        roleId: hostRole.id,
        assignedBy: input.userId,
        reason: input.reason,
      },
      client,
    );
    await tenantRepository.setSessionTenant(tenant.id, client);
    await auditEventRepository.record(
      {
        tenantId: tenant.id,
        actor: {
          type: "user",
          id: input.userId,
          email: input.email,
          name: input.ownerName,
        },
        action: "tenant.registered",
        targetType: "tenant",
        targetId: tenant.id,
        after: { subdomain },
        outcome: "allowed",
        requestId: requestContext.get()?.requestId,
      },
      client,
    );
    return tenant.id;
  }

}

export const accountService = new AccountService();
