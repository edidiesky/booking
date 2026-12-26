import { PoolClient } from "pg";
import { query, queryOne } from "@booking/shared";
import logger from "../../utils/logger";
import { requestContext } from "../../context/requestContext";

export interface UserRole {
  id: string;
  user_id: string;
  tenant_id: string;
  role_id: string;
  assigned_by: string;
  assigned_at: Date;
  reason?: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  // joined fields
  role_name?: string;
  role_slug?: string;
}

function ctx() {
  return requestContext.get() ?? {};
}

export class UserRoleRepository {
  /**
   * @description Assign user role
   * @param {object} data - Data
   * @param {PoolClient} [client] - Client
   * @returns {Promise<UserRole>} The query result
   */
  async assign(
    data: {
      userId: string;
      tenantId: string | null;
      roleId: string;
      assignedBy: string;
      reason?: string;
    },
    client?: PoolClient,
  ): Promise<UserRole> {
    const run = async <T>(sql: string, params: unknown[]) => {
      if (client) {
        const r = await client.query(sql, params);
        return r.rows[0] as T;
      }
      return (await queryOne<T>(sql, params)) as T;
    };

    if (client) {
    const row = await run<UserRole>(
      `SELECT * FROM app.assign_user_role($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::text)`,
      [
        data.userId,
        data.tenantId,
        data.roleId,
        data.assignedBy,
        data.reason ?? null,
      ],
    );
    logger.info("user_role_assigned", {
      event: "user_role_assigned",
      userId: data.userId,
      tenantId: data.tenantId,
      roleId: data.roleId,
      via: "app.assign_user_role",
      ...ctx(),
    });
    return row!;
  }

    if (data.tenantId) {
      const updated = await run<UserRole>(
        `UPDATE user_roles
       SET role_id = $3, assigned_by = $4, assigned_at = now(),
           reason = $5, is_active = true, updated_at = now()
       WHERE user_id = $1 AND tenant_id = $2
       RETURNING *`,
        [
          data.userId,
          data.tenantId,
          data.roleId,
          data.assignedBy,
          data.reason ?? null,
        ],
      );
      if (updated) {
        logger.info("user_role_assigned", {
          event: "user_role_assigned",
          userId: data.userId,
          tenantId: data.tenantId,
          roleId: data.roleId,
          ...ctx(),
        });
        return updated;
      }
      const inserted = await run<UserRole>(
        `INSERT INTO user_roles (user_id, tenant_id, role_id, assigned_by, reason)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
        [
          data.userId,
          data.tenantId,
          data.roleId,
          data.assignedBy,
          data.reason ?? null,
        ],
      );
      logger.info("user_role_assigned", {
        event: "user_role_assigned",
        userId: data.userId,
        tenantId: data.tenantId,
        roleId: data.roleId,
        ...ctx(),
      });
      return inserted!;
    }

    // platform-wide (tenant_id IS NULL)
    const updated = await run<UserRole>(
      `UPDATE user_roles
     SET role_id = $2, assigned_by = $3, assigned_at = now(),
         reason = $4, is_active = true, updated_at = now()
     WHERE user_id = $1 AND tenant_id IS NULL
     RETURNING *`,
      [data.userId, data.roleId, data.assignedBy, data.reason ?? null],
    );
    if (updated) return updated;

    const inserted = await run<UserRole>(
      `INSERT INTO user_roles (user_id, tenant_id, role_id, assigned_by, reason)
     VALUES ($1, NULL, $2, $3, $4)
     RETURNING *`,
      [data.userId, data.roleId, data.assignedBy, data.reason ?? null],
    );
    return inserted!;
  }

  /**
   * @description Get role ids by user id
   * @param {string} userId - User id
   * @param {string | null} tenantId - Tenant id
   * @returns {Promise<string[]>} The query result
   */
  async getRoleIdsByUserId(
    userId: string,
    tenantId: string | null,
  ): Promise<string[]> {
    const rows = await query<{ role_id: string }>(
      `SELECT role_id FROM user_roles
     WHERE user_id = $1 AND tenant_id IS NOT DISTINCT FROM $2 AND is_active = true`,
      [userId, tenantId],
    );
    return rows.map((r) => r.role_id);
  }

  /**
   * @description Find by user and tenant
   * @param {string} userId - User id
   * @param {string} tenantId - Tenant id
   * @returns {Promise<UserRole | null>} The query result
   */
  async findByUserAndTenant(
    userId: string,
    tenantId: string,
  ): Promise<UserRole | null> {
    return queryOne<UserRole>(
      `SELECT ur.*, r.name AS role_name, r.slug AS role_slug
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = $1 AND ur.tenant_id = $2 AND ur.is_active = true`,
      [userId, tenantId],
    );
  }

  /**
   * @description Find by user id
   * @param {string} userId - User id
   * @returns {Promise<UserRole[]>} The query result
   */
  async findByUserId(userId: string): Promise<UserRole[]> {
    return query<UserRole>(
      `SELECT ur.*, r.name AS role_name, r.slug AS role_slug
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = $1 AND ur.is_active = true`,
      [userId],
    );
  }

  /**
   * @description Find active by role
   * @param {string} roleId - Role id
   * @param {string} tenantId - Tenant id
   * @returns The query result
   */
  async findActiveByRole(
    roleId: string,
    tenantId: string,
  ): Promise<
    Array<
      UserRole & { first_name?: string; last_name?: string; email?: string }
    >
  > {
    return query(
      `SELECT ur.*, u.first_name, u.last_name, u.email
       FROM user_roles ur
       JOIN users u ON u.id = ur.user_id
       WHERE ur.role_id = $1 AND ur.tenant_id = $2 AND ur.is_active = true
       ORDER BY u.first_name ASC`,
      [roleId, tenantId],
    );
  }

  /**
   * @description Deactivate user role
   * @param {string} userId - User id
   * @param {string} tenantId - Tenant id
   * @returns {Promise<void>} Nothing
   */
  async deactivate(userId: string, tenantId: string): Promise<void> {
    await query(
      `UPDATE user_roles SET is_active = false, updated_at = now()
       WHERE user_id = $1 AND tenant_id = $2`,
      [userId, tenantId],
    );
    logger.info("user_role_deactivated", {
      event: "user_role_deactivated",
      userId,
      tenantId,
      ...ctx(),
    });
  }

  /**
   * @description Find all by tenant
   * @param {string} tenantId - Tenant id
   * @returns The query result
   */
  async findAllByTenant(tenantId: string): Promise<
    Array<
      UserRole & {
        first_name?: string;
        last_name?: string;
        email?: string;
        two_factor_enabled?: boolean;
        last_active_at?: Date | null;
        profile_image?: string | null;
      }
    >
  > {
    return query(
      `SELECT ur.*, r.name AS role_name, r.slug AS role_slug,
            u.first_name, u.last_name, u.email,
            u.two_factor_enabled, u.last_active_at, u.profile_image
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     JOIN users u ON u.id  = ur.user_id
     WHERE ur.tenant_id = $1 AND ur.is_active = true
     ORDER BY ur.assigned_at DESC`,
      [tenantId],
    );
  }
}

export const userRoleRepository = new UserRoleRepository();
