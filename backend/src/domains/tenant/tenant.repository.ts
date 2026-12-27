import { PoolClient } from "pg";
import { query, queryOne } from "@booking/shared";
import {
  TenantStatus,
  CancellationPolicyTier,
  TenantSettings,
} from "../../types";

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  owner_user_id: string;
  platform_fee_pct: number;
  cancellation_policy: CancellationPolicyTier[];
  status: TenantStatus;
  settings: TenantSettings;
  bio?: string;
  avatar_url?: string;
  city?: string;
  state?: string;
  country?: string;
  created_at: Date;
  updated_at: Date;
  subdomain: string | null;
  custom_domain: string | null;
  custom_domain_status: "none" | "pending" | "verified" | "failed";
  custom_domain_verified_at: string | null;
  custom_domain_verification_token: string | null;
  caddy_subdomain_route_id: string | null;
  caddy_custom_route_id: string | null;
}

export interface SetupStatusRow {
  has_property: boolean;
  has_payout: boolean;
  has_teammate: boolean;
}

export class TenantRepository {
  /**
   * @description Get setup status
   * @param {string} tenantId - Tenant id
   * @returns {Promise<SetupStatusRow | null>} The query result
   */
  getSetupStatus(tenantId: string): Promise<SetupStatusRow | null> {
    return queryOne<SetupStatusRow>(
      `SELECT
         EXISTS (SELECT 1 FROM properties WHERE tenant_id = $1)
           AS has_property,
         EXISTS (SELECT 1 FROM tenant_payout_accounts WHERE tenant_id = $1)
           AS has_payout,
         (SELECT COUNT(DISTINCT user_id) FROM user_roles WHERE tenant_id = $1) > 1
           OR EXISTS (SELECT 1 FROM invitations
                      WHERE tenant_id = $1 AND status IN ('pending', 'accepted'))
           AS has_teammate`,
      [tenantId],
    );
  }

  /**
   * @description Find by slug
   * @param {string} slug - Slug
   * @returns {Promise<Tenant | null>} The query result
   */
  async findBySlug(slug: string): Promise<Tenant | null> {
    return queryOne<Tenant>(`SELECT * FROM tenants WHERE slug = $1 LIMIT 1`, [
      slug,
    ]);
  }

  /**
   * @description Find by id
   * @param {string} id - Id
   * @returns {Promise<Tenant | null>} The query result
   */
  async findById(id: string): Promise<Tenant | null> {
    return queryOne<Tenant>(`SELECT * FROM tenants WHERE id = $1`, [id]);
  }

  /**
   * @description Create tenant
   * @param {object} data - Data
   * @param {PoolClient} [client] - Client
   * @returns {Promise<Tenant>} The query result
   */
  async create(
    data: {
      slug: string;
      name: string;
      ownerUserId: string;
      platformFeePct?: number;
      companySize?: string;
    },
    client?: PoolClient,
  ): Promise<Tenant> {
    const sql = `INSERT INTO tenants (slug, name, owner_user_id, platform_fee_pct, status, company_size)
               VALUES ($1, $2, $3, $4, 'active', $5) RETURNING *`;
    const params = [
      data.slug,
      data.name,
      data.ownerUserId,
      data.platformFeePct ?? 10.0,
      data.companySize ?? null,
    ];
    const row = client
      ? ((await client.query(sql, params)).rows[0] as Tenant)
      : await queryOne<Tenant>(sql, params);
    return row!;
  }

  /**
   * @description Scope the rest of the transaction to a tenant for RLS
   * @param {string} tenantId - Tenant id
   * @param {PoolClient} client - Client
   * @returns {Promise<void>} Nothing
   */
  async setSessionTenant(tenantId: string, client: PoolClient): Promise<void> {
    await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [tenantId]);
  }

  /**
   * @description Update settings
   * @param {string} id - Id
   * @param {Partial<TenantSettings>} settings - Settings
   * @returns {Promise<Tenant | null>} The query result
   */
  async updateSettings(
    id: string,
    settings: Partial<TenantSettings>,
  ): Promise<Tenant | null> {
    return queryOne<Tenant>(
      `UPDATE tenants SET settings = settings || $1::jsonb, updated_at = now() WHERE id = $2 RETURNING *`,
      [JSON.stringify(settings), id],
    );
  }

  /**
   * @description Update profile
   * @param {string} id - Id
   * @param {object} data - Data
   * @returns {Promise<Tenant | null>} The query result
   */
  async updateProfile(
    id: string,
    data: {
      bio?: string;
      avatarUrl?: string;
      city?: string;
      state?: string;
      country?: string;
    },
  ): Promise<Tenant | null> {
    return queryOne<Tenant>(
      `UPDATE tenants SET
         bio        = COALESCE($1, bio),
         avatar_url = COALESCE($2, avatar_url),
         city       = COALESCE($3, city),
         state      = COALESCE($4, state),
         country    = COALESCE($5, country),
         updated_at = now()
       WHERE id = $6
       RETURNING *`,
      [
        data.bio ?? null,
        data.avatarUrl ?? null,
        data.city ?? null,
        data.state ?? null,
        data.country ?? null,
        id,
      ],
    );
  }

  /**
   * @description Update cancellation policy
   * @param {string} id - Id
   * @param {CancellationPolicyTier[]} policy - Policy
   * @returns {Promise<Tenant | null>} The query result
   */
  async updateCancellationPolicy(
    id: string,
    policy: CancellationPolicyTier[],
  ): Promise<Tenant | null> {
    return queryOne<Tenant>(
      `UPDATE tenants SET cancellation_policy = $1::jsonb, updated_at = now() WHERE id = $2 RETURNING *`,
      [JSON.stringify(policy), id],
    );
  }

  /**
   * @description Slug exists
   * @param {string} slug - Slug
   * @returns {Promise<boolean>} The query result
   */
  async slugExists(slug: string): Promise<boolean> {
    const row = await queryOne<{ count: string }>(
      `SELECT COUNT(*) AS count FROM tenants WHERE slug = $1`,
      [slug],
    );
    return parseInt(row?.count ?? "0", 10) > 0;
  }

  /**
   * @description List all
   * @param {unknown} [page] - Page
   * @param {unknown} [limit] - Limit
   * @returns {Promise<Tenant[]>} The query result
   */
  async listAll(page = 1, limit = 20): Promise<Tenant[]> {
    const offset = (page - 1) * limit;
    return query<Tenant>(
      `SELECT * FROM tenants ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
  }

  /**
   * @description Update status
   * @param {string} id - Id
   * @param {TenantStatus} status - Status
   * @param {PoolClient} [client] - Client
   * @returns {Promise<Tenant | null>} The query result
   */
  async updateStatus(
    id: string,
    status: TenantStatus,
    client?: PoolClient,
  ): Promise<Tenant | null> {
    const sql = `UPDATE tenants SET status = $1, updated_at = now() WHERE id = $2 RETURNING *`;
    if (client)
      return (await client.query<Tenant>(sql, [status, id])).rows[0] ?? null;
    return queryOne<Tenant>(sql, [status, id]);
  }

  /**
   * @description Count all by status
   * @returns {Promise<{ active: number; suspended: number; draft: number; }>} The query result
   */
  async countAllByStatus(): Promise<{
    active: number;
    suspended: number;
    draft: number;
  }> {
    const row = await queryOne<{
      active: string;
      suspended: string;
      draft: string;
    }>(
      `SELECT
       COUNT(*) FILTER (WHERE status = 'active')    AS active,
       COUNT(*) FILTER (WHERE status = 'suspended')  AS suspended,
       COUNT(*) FILTER (WHERE status = 'draft')      AS draft
     FROM tenants`,
    );
    return {
      active: Number(row?.active ?? 0),
      suspended: Number(row?.suspended ?? 0),
      draft: Number(row?.draft ?? 0),
    };
  }

  /**
   * @description Find by custom domain
   * @param {string} domain - Domain
   * @returns {Promise<Tenant | null>} The query result
   */
  async findByCustomDomain(domain: string): Promise<Tenant | null> {
    return queryOne<Tenant>(
      `SELECT * FROM tenants WHERE custom_domain = $1 LIMIT 1`,
      [domain],
    );
  }

  /**
   * @description Set caddy subdomain route id
   * @param {string} tenantId - Tenant id
   * @param {string} routeId - Route id
   * @param {PoolClient} [client] - Client
   * @returns {Promise<void>} Nothing
   */
  async setCaddySubdomainRouteId(
    tenantId: string,
    routeId: string,
    client?: PoolClient,
  ): Promise<void> {
    const sql = `UPDATE tenants SET caddy_subdomain_route_id = $1 WHERE id = $2`;
    if (client) {
      await client.query(sql, [routeId, tenantId]);
      return;
    }
    await query(sql, [routeId, tenantId]);
  }

  /**
   * @description Set pending custom domain
   * @param {string} tenantId - Tenant id
   * @param {string} domain - Domain
   * @param {string} verificationToken - Verification token
   * @returns {Promise<Tenant | null>} The query result
   */
  async setPendingCustomDomain(
    tenantId: string,
    domain: string,
    verificationToken: string,
  ): Promise<Tenant | null> {
    return queryOne<Tenant>(
      `UPDATE tenants
       SET custom_domain = $1, custom_domain_status = 'pending',
           custom_domain_verification_token = $2, updated_at = now()
       WHERE id = $3 RETURNING *`,
      [domain, verificationToken, tenantId],
    );
  }

  /**
   * @description Mark custom domain verified
   * @param {string} tenantId - Tenant id
   * @param {string} caddyRouteId - Caddy route id
   * @param {PoolClient} [client] - Client
   * @returns {Promise<Tenant | null>} The query result
   */
  async markCustomDomainVerified(
    tenantId: string,
    caddyRouteId: string,
    client?: PoolClient,
  ): Promise<Tenant | null> {
    const sql = `UPDATE tenants
       SET custom_domain_status = 'verified', custom_domain_verified_at = now(),
           caddy_custom_route_id = $1, updated_at = now()
       WHERE id = $2 RETURNING *`;
    if (client)
      return (
        (await client.query<Tenant>(sql, [caddyRouteId, tenantId])).rows[0] ??
        null
      );
    return queryOne<Tenant>(sql, [caddyRouteId, tenantId]);
  }

  /**
   * @description Mark custom domain failed
   * @param {string} tenantId - Tenant id
   * @returns {Promise<void>} Nothing
   */
  async markCustomDomainFailed(tenantId: string): Promise<void> {
    await query(
      `UPDATE tenants SET custom_domain_status = 'failed', updated_at = now() WHERE id = $1`,
      [tenantId],
    );
  }

  /**
   * @description Clear custom domain
   * @param {string} tenantId - Tenant id
   * @param {PoolClient} [client] - Client
   * @returns {Promise<Tenant | null>} The query result
   */
  async clearCustomDomain(
    tenantId: string,
    client?: PoolClient,
  ): Promise<Tenant | null> {
    const sql = `UPDATE tenants
       SET custom_domain = NULL, custom_domain_status = 'none',
           custom_domain_verified_at = NULL, custom_domain_verification_token = NULL,
           caddy_custom_route_id = NULL, updated_at = now()
       WHERE id = $1 RETURNING *`;
    if (client)
      return (await client.query<Tenant>(sql, [tenantId])).rows[0] ?? null;
    return queryOne<Tenant>(sql, [tenantId]);
  }

  /**
   * @description Find by subdomain
   * @param {string} subdomain - Subdomain
   * @returns {Promise<Tenant | null>} The query result
   */
  async findBySubdomain(subdomain: string): Promise<Tenant | null> {
    return queryOne<Tenant>(
      `SELECT * FROM tenants WHERE subdomain = $1 LIMIT 1`,
      [subdomain],
    );
  }

  /**
   * @description Set subdomain
   * @param {string} tenantId - Tenant id
   * @param {string} subdomain - Subdomain
   * @param {PoolClient} [client] - Client
   * @returns {Promise<Tenant | null>} The query result
   */
  async setSubdomain(
    tenantId: string,
    subdomain: string,
    client?: PoolClient,
  ): Promise<Tenant | null> {
    const sql = `UPDATE tenants SET subdomain = $1, updated_at = now() WHERE id = $2 RETURNING *`;
    if (client)
      return (
        (await client.query<Tenant>(sql, [subdomain, tenantId])).rows[0] ?? null
      );
    return queryOne<Tenant>(sql, [subdomain, tenantId]);
  }
}

export const tenantRepository = new TenantRepository();
