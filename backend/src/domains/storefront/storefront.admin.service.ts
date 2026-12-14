import { AppError } from "@booking/shared";
import {
  storefrontAdminRepository,
  type AdminStorefrontRow,
} from "./storefront.admin.repository";
import type { AdminFilter } from "./storefront.admin.schema";

const storefrontUrl = (r: AdminStorefrontRow): string | null => {
  if (r.custom_domain && r.custom_domain_status === "verified") {
    return `https://${r.custom_domain}`;
  }
  const platform = process.env.PLATFORM_DOMAIN;
  return r.subdomain && platform ? `https://${r.subdomain}.${platform}` : null;
};

const toStorefront = (r: AdminStorefrontRow) => ({
  tenantId: r.tenant_id,
  tenantName: r.tenant_name,
  ownerEmail: r.owner_email,
  tenantStatus: r.tenant_status,
  subdomain: r.subdomain,
  customDomain: r.custom_domain,
  customDomainStatus: r.custom_domain_status,
  url: storefrontUrl(r),
  liveVersion: r.live_version,
  livePublishedAt: r.live_published_at,
  draftUpdatedAt: r.draft_updated_at,
  hasUnpublishedChanges: r.has_unpublished_changes,
  activeListings: r.active_listings,
  createdAt: r.created_at,
  health: r.health,
});

/** LIKE wildcards in admin input are literals, not patterns. */
const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");

export const storefrontAdminService = {
  async list(args: {
    page: number;
    limit: number;
    search: string;
    filter: AdminFilter;
  }) {
    const rows = await storefrontAdminRepository.overview(
      args.search ? escapeLike(args.search) : null,
      args.filter,
      args.limit,
      (args.page - 1) * args.limit,
    );
    const totalCount = Number(rows[0]?.total_count ?? 0);
    return {
      storefronts: rows.map(toStorefront),
      page: args.page,
      limit: args.limit,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / args.limit)),
    };
  },

  async stats() {
    const r = await storefrontAdminRepository.stats();
    return {
      total: r?.total ?? 0,
      reachable: r?.reachable ?? 0,
      customised: r?.customised ?? 0,
      needsAttention: r?.needs_attention ?? 0,
      domainPending: r?.domain_pending ?? 0,
      domainFailed: r?.domain_failed ?? 0,
      noListings: r?.no_listings ?? 0,
      suspended: r?.suspended ?? 0,
    };
  },

  async detail(tenantId: string) {
    const d = await storefrontAdminRepository.detail(tenantId);
    if (!d) throw AppError.notFound("Tenant not found.");
    return {
      storefront: toStorefront(d.tenant),
      liveConfig: d.liveConfig,
      versions: d.versions,
    };
  },
};
