
import { permissionRepository } from "./permission.repository";
import { rolePermissionRepository } from "../role/role-permission.repository";
import { roleRepository } from "../role/role.repository";
import { permissionResolver } from "./permission.resolver";
import { auditRepository } from "../audit/audit.repository";
import { AppError } from "../../utils/AppError";
import logger from "../../utils/logger";
import { requestContext } from "../../context/requestContext";
import { auditEventRepository } from "../audit/auditEvent.repository";
import { withTransaction } from "@booking/shared";
import { addPermissionToRoleSchema, removePermissionFromRoleSchema } from "./permission.validator";

function ctx() {
  return requestContext.get() ?? {};
}

export class PermissionService {
  /**
   * @description List all
   * @returns The result of list all
   */
  async listAll() {
    const permissions = await permissionRepository.findAll();
    logger.info("permissions_listed", {
      event: "permissions_listed",
      count: permissions.length,
      ...ctx(),
    });
    return permissions;
  }

  /**
   * @description Get by role
   * @param {string} roleId - Role id
   * @returns The result of get by role
   */
  async getByRole(roleId: string) {
    const role = await roleRepository.findById(roleId);
    if (!role) throw AppError.notFound("Role.");

    const rolePerms = await rolePermissionRepository.findByRoleId(roleId);
    if (!rolePerms.length) return [];

    const permIds = rolePerms.map((rp) => rp.permission_id);
    const perms = await permissionRepository.findByIds(permIds);

    logger.info("role_permissions_retrieved", {
      event: "role_permissions_retrieved",
      roleId,
      count: perms.length,
      ...ctx(),
    });
    return perms;
  }

  /**
   * @description Add permission to role
   * @param {unknown} body - Body
   * @param {string} requestingUserId - Requesting user id
   * @param {string} [tenantId] - Tenant id
   * @returns Nothing
   */
  async addPermissionToRole(
    body: unknown,
    requestingUserId: string,
    tenantId?: string,
  ) {
    const { error, value } = addPermissionToRoleSchema.validate(body, {
      abortEarly: false,
      stripUnknown: true,
    });
    if (error) throw AppError.badRequest(error.details[0].message);

    const { roleId, permissionId } = value as {
      roleId: string;
      permissionId: string;
    };

    const [role, perm] = await Promise.all([
      roleRepository.findById(roleId),
      permissionRepository.findById(permissionId),
    ]);

    if (!role) throw AppError.notFound("Role.");
    if (!perm) throw AppError.notFound("Permission.");
    if (role.is_system)
      throw AppError.forbidden("Cannot modify permissions on system roles.");

    const already = await rolePermissionRepository.exists(roleId, permissionId);
    if (already)
      throw AppError.conflict("Permission is already assigned to this role.");

    await rolePermissionRepository.add(roleId, permissionId);

    // Invalidate caches for all users with this role in the tenant scope
    if (tenantId) await permissionResolver.invalidateAllInTenant(tenantId);
    const client = requestContext.get()?.dbClient;
    const payload = {
      tenantId: role.tenant_id!,
      actor: { type: "user" as const, id: requestingUserId },
      action: "role.permission_granted",
      targetType: "role",
      targetId: roleId,
      changedFields: ["permissions"],
      after: { permissionId, resource: perm.resource, action: perm.action },
      outcome: "allowed" as const,
      requestId: requestContext.get()?.requestId,
    };
    if (client) await auditEventRepository.record(payload, client);
    else await withTransaction((c) => auditEventRepository.record(payload, c));

    await auditRepository.log({
      action: "updated",
      resource: "role_permission",
      resourceId: roleId,
      tenantId,
      userId: requestingUserId,
      newValue: { permissionId, action: "added" },
    });

    logger.info("permission_added_to_role", {
      event: "permission_added_to_role",
      roleId,
      permissionId,
      ...ctx(),
    });
  }

  /**
   * @description Remove permission from role
   * @param {unknown} body - Body
   * @param {string} requestingUserId - Requesting user id
   * @param {string} [tenantId] - Tenant id
   * @returns Nothing
   */
  async removePermissionFromRole(
    body: unknown,
    requestingUserId: string,
    tenantId?: string,
  ) {
    const { error, value } = removePermissionFromRoleSchema.validate(body, {
      abortEarly: false,
      stripUnknown: true,
    });
    if (error) throw AppError.badRequest(error.details[0].message);

    const { roleId, permissionId } = value as {
      roleId: string;
      permissionId: string;
    };

    const role = await roleRepository.findById(roleId);
    if (!role) throw AppError.notFound("Role.");
    if (role.is_system)
      throw AppError.forbidden("Cannot modify permissions on system roles.");

    const perm = await permissionRepository.findById(permissionId);

    await rolePermissionRepository.remove(roleId, permissionId);

    if (tenantId) await permissionResolver.invalidateAllInTenant(tenantId);
    const client = requestContext.get()?.dbClient;
    const payload = {
      tenantId: role.tenant_id!,
      actor: { type: "user" as const, id: requestingUserId },
      action: "role.permission_revoked",
      targetType: "role",
      targetId: roleId,
      changedFields: ["permissions"],
      before: perm
        ? { permissionId, resource: perm.resource, action: perm.action }
        : { permissionId },
      outcome: "allowed" as const,
      requestId: requestContext.get()?.requestId,
    };
    if (client) await auditEventRepository.record(payload, client);
    else await withTransaction((c) => auditEventRepository.record(payload, c));

    await auditRepository.log({
      action: "deleted",
      resource: "role_permission",
      resourceId: roleId,
      tenantId,
      userId: requestingUserId,
      newValue: { permissionId, action: "removed" },
    });

    logger.info("permission_removed_from_role", {
      event: "permission_removed_from_role",
      roleId,
      permissionId,
      ...ctx(),
    });
  }
}

export const permissionService = new PermissionService();
