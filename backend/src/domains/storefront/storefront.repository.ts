import { PoolClient } from "pg";
import { query, queryOne } from "@booking/shared";
import type { StorefrontConfig } from "./storefront.schema";

export interface DraftRow {
  config: StorefrontConfig;
  rev: number;
}

export interface VersionRow {
  version: number;
  source_rev: number;
  is_live: boolean;
  published_at: Date;
}

export interface HostStorefrontRow {
  id: string;
  name: string;
  avatar_url: string | null;
  bio: string | null;
  city: string | null;
  config: StorefrontConfig | null;
}

const HOST_SELECT = `
  SELECT t.id, t.name, t.avatar_url, t.bio, t.city, v.config
  FROM tenants t
  LEFT JOIN storefront_versions v ON v.tenant_id = t.id AND v.is_live
  WHERE t.status = 'active'`;

export const storefrontRepository = {
  findBySubdomain(subdomain: string): Promise<HostStorefrontRow | null> {
    return queryOne<HostStorefrontRow>(`${HOST_SELECT} AND t.subdomain = $1`, [
      subdomain,
    ]);
  },

  findByVerifiedCustomDomain(domain: string): Promise<HostStorefrontRow | null> {
    return queryOne<HostStorefrontRow>(
      `${HOST_SELECT} AND t.custom_domain = $1 AND t.custom_domain_status = 'verified'`,
      [domain],
    );
  },

  findDraft(tenantId: string): Promise<DraftRow | null> {
    return queryOne<DraftRow>(
      `SELECT config, rev FROM storefront_drafts WHERE tenant_id = $1`,
      [tenantId],
    );
  },

  insertDraft(
    tenantId: string,
    config: StorefrontConfig,
    userId: string,
  ): Promise<DraftRow | null> {
    return queryOne<DraftRow>(
      `INSERT INTO storefront_drafts (tenant_id, config, rev, updated_by)
       VALUES ($1, $2, 1, $3)
       ON CONFLICT (tenant_id) DO NOTHING
       RETURNING config, rev`,
      [tenantId, JSON.stringify(config), userId],
    );
  },

  updateDraft(
    tenantId: string,
    config: StorefrontConfig,
    expectedRev: number,
    userId: string,
  ): Promise<DraftRow | null> {
    return queryOne<DraftRow>(
      `UPDATE storefront_drafts
       SET config = $2, rev = rev + 1, updated_by = $4, updated_at = now()
       WHERE tenant_id = $1 AND rev = $3
       RETURNING config, rev`,
      [tenantId, JSON.stringify(config), expectedRev, userId],
    );
  },

  async lockDraft(tenantId: string, client: PoolClient): Promise<DraftRow | null> {
    const res = await client.query<DraftRow>(
      `SELECT config, rev FROM storefront_drafts WHERE tenant_id = $1 FOR UPDATE`,
      [tenantId],
    );
    return res.rows[0] ?? null;
  },

  async nextVersion(tenantId: string, client: PoolClient): Promise<number> {
    const res = await client.query<{ next: number }>(
      `SELECT COALESCE(MAX(version), 0) + 1 AS next
       FROM storefront_versions WHERE tenant_id = $1`,
      [tenantId],
    );
    return res.rows[0]!.next;
  },

  async clearLive(tenantId: string, client: PoolClient): Promise<void> {
    await client.query(
      `UPDATE storefront_versions SET is_live = false
       WHERE tenant_id = $1 AND is_live`,
      [tenantId],
    );
  },

  async insertLiveVersion(
    args: {
      tenantId: string;
      version: number;
      sourceRev: number;
      config: StorefrontConfig;
      userId: string;
    },
    client: PoolClient,
  ): Promise<void> {
    await client.query(
      `INSERT INTO storefront_versions
         (tenant_id, version, source_rev, config, is_live, published_by)
       VALUES ($1, $2, $3, $4, true, $5)`,
      [
        args.tenantId,
        args.version,
        args.sourceRev,
        JSON.stringify(args.config),
        args.userId,
      ],
    );
  },

  async setLive(
    tenantId: string,
    version: number,
    client: PoolClient,
  ): Promise<boolean> {
    const res = await client.query(
      `UPDATE storefront_versions SET is_live = true
       WHERE tenant_id = $1 AND version = $2`,
      [tenantId, version],
    );
    return res.rowCount === 1;
  },

  findLiveVersion(tenantId: string): Promise<VersionRow | null> {
    return queryOne<VersionRow>(
      `SELECT version, source_rev, is_live, published_at
       FROM storefront_versions WHERE tenant_id = $1 AND is_live`,
      [tenantId],
    );
  },

  listVersions(tenantId: string): Promise<VersionRow[]> {
    return query<VersionRow>(
      `SELECT version, source_rev, is_live, published_at
       FROM storefront_versions WHERE tenant_id = $1
       ORDER BY version DESC LIMIT 50`,
      [tenantId],
    );
  },
};
