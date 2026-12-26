import { query, queryOne } from "@booking/shared";
import type { StorefrontConfig } from "./storefront.schema";
import type { AdminFilter } from "./storefront.admin.schema";

export type HealthFlag =
  | "suspended"
  | "no_address"
  | "domain_failed"
  | "domain_pending"
  | "no_listings";

export type CustomDomainStatus = "none" | "pending" | "verified" | "failed";

export interface AdminStorefrontRow {
  tenant_id: string;
  tenant_name: string;
  owner_email: string | null;
  tenant_status: string;
  subdomain: string | null;
  custom_domain: string | null;
  custom_domain_status: CustomDomainStatus;
  live_version: number | null;
  live_published_at: Date | string | null;
  draft_updated_at: Date | string | null;
  has_unpublished_changes: boolean;
  active_listings: number;
  created_at: Date | string;
  health: HealthFlag[];
}

export interface AdminStatsRow {
  total: number;
  reachable: number;
  customised: number;
  needs_attention: number;
  domain_pending: number;
  domain_failed: number;
  no_listings: number;
  suspended: number;
}

export interface AdminDetailRow {
  tenant: AdminStorefrontRow;
  liveConfig: StorefrontConfig | null;
  versions: {
    version: number;
    isLive: boolean;
    publishedAt: string;
    publishedBy: string | null;
  }[];
}

export const storefrontAdminRepository = {
  overview(
    search: string | null,
    filter: AdminFilter,
    limit: number,
    offset: number,
  ) {
    return query<AdminStorefrontRow & { total_count: string }>(
      `SELECT * FROM public.storefront_admin_overview($1, $2, $3, $4)`,
      [search, filter, limit, offset],
    );
  },

  stats() {
    return queryOne<AdminStatsRow>(`SELECT * FROM public.storefront_admin_stats()`);
  },

  async detail(tenantId: string): Promise<AdminDetailRow | null> {
    const row = await queryOne<{ detail: AdminDetailRow | null }>(
      `SELECT public.storefront_admin_detail($1) AS detail`,
      [tenantId],
    );
    return row?.detail ?? null;
  },
};
