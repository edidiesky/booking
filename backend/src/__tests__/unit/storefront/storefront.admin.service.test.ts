import { describe, it, expect, jest, beforeEach } from "@jest/globals";

jest.mock("@booking/shared", () => ({
  AppError: { notFound: (m: string) => Object.assign(new Error(m), { status: 404 }) },
}));
jest.mock("../../../domains/storefront/storefront.admin.repository", () => ({
  storefrontAdminRepository: { overview: jest.fn(), stats: jest.fn(), detail: jest.fn() },
}));

import { storefrontAdminService as svc } from "../../../domains/storefront/storefront.admin.service";
import { storefrontAdminRepository as repo } from "../../../domains/storefront/storefront.admin.repository";
import { adminListQuerySchema, adminTenantParamSchema } from "../../../domains/storefront/storefront.admin.schema";

const m = (fn: unknown) => fn as jest.Mock<any>;
const row = (over: Record<string, unknown> = {}) => ({
  tenant_id: "t1", tenant_name: "Acme", owner_email: "o@acme.test", tenant_status: "active",
  subdomain: "acme", custom_domain: null, custom_domain_status: "none",
  live_version: null, live_published_at: null, draft_updated_at: null,
  has_unpublished_changes: false, active_listings: 2, created_at: "2026-01-01T00:00:00Z",
  health: [], total_count: "42", ...over,
});

beforeEach(() => {
  jest.resetAllMocks();
  process.env.PLATFORM_DOMAIN = "bukkings.space";
});

describe("list", () => {
  it("maps rows, paginates and parses the bigint total", async () => {
    m(repo.overview).mockResolvedValue([row(), row({ tenant_id: "t2" })]);
    const res = await svc.list({ page: 3, limit: 10, search: "", filter: "all" });
    expect(repo.overview).toHaveBeenCalledWith(null, "all", 10, 20);
    expect(res).toMatchObject({ totalCount: 42, totalPages: 5, page: 3, limit: 10 });
    expect(res.storefronts[0]).toMatchObject({ tenantId: "t1", tenantName: "Acme", activeListings: 2 });
  });

  it("escapes LIKE wildcards so admin search is literal", async () => {
    m(repo.overview).mockResolvedValue([]);
    await svc.list({ page: 1, limit: 25, search: "100%_a\\b", filter: "all" });
    expect(repo.overview).toHaveBeenCalledWith("100\\%\\_a\\\\b", "all", 25, 0);
  });

  it("returns an empty page cleanly", async () => {
    m(repo.overview).mockResolvedValue([]);
    expect(await svc.list({ page: 1, limit: 25, search: "", filter: "attention" })).toMatchObject({
      storefronts: [], totalCount: 0, totalPages: 1,
    });
  });

  it("prefers a verified custom domain for the storefront URL", async () => {
    m(repo.overview).mockResolvedValue([
      row({ custom_domain: "stays.acme.com", custom_domain_status: "verified" }),
      row({ tenant_id: "t2", custom_domain: "x.example", custom_domain_status: "pending" }),
      row({ tenant_id: "t3", subdomain: null }),
    ]);
    const { storefronts } = await svc.list({ page: 1, limit: 25, search: "", filter: "all" });
    expect(storefronts.map((s) => s.url)).toEqual([
      "https://stays.acme.com",
      "https://acme.bukkings.space",
      null,
    ]);
  });
});

describe("stats", () => {
  it("maps columns and defaults to zeros", async () => {
    m(repo.stats).mockResolvedValue({ total: 8, reachable: 6, customised: 2, needs_attention: 5, domain_pending: 1, domain_failed: 1, no_listings: 2, suspended: 1 });
    expect(await svc.stats()).toEqual({ total: 8, reachable: 6, customised: 2, needsAttention: 5, domainPending: 1, domainFailed: 1, noListings: 2, suspended: 1 });
    m(repo.stats).mockResolvedValue(null);
    expect((await svc.stats()).total).toBe(0);
  });
});

describe("detail", () => {
  it("404s for an unknown tenant", async () => {
    m(repo.detail).mockResolvedValue(null);
    await expect(svc.detail("nope")).rejects.toThrow(/Tenant not found/);
  });

  it("returns storefront, live config and history", async () => {
    m(repo.detail).mockResolvedValue({ tenant: row(), liveConfig: { headline: "Hi" }, versions: [{ version: 1 }] });
    const d = await svc.detail("t1");
    expect(d.storefront.tenantId).toBe("t1");
    expect(d.liveConfig).toEqual({ headline: "Hi" });
    expect(d.versions).toHaveLength(1);
  });
});

describe("query schemas", () => {
  it("applies defaults and caps the limit", () => {
    expect(adminListQuerySchema.validate({}).value).toEqual({ page: 1, limit: 25, search: "", filter: "all" });
    expect(adminListQuerySchema.validate({ limit: 101 }).error).toBeDefined();
    expect(adminListQuerySchema.validate({ page: 0 }).error).toBeDefined();
  });
  it("rejects unknown filters and non-uuid tenant ids", () => {
    expect(adminListQuerySchema.validate({ filter: "everything" }).error).toBeDefined();
    expect(adminTenantParamSchema.validate({ tenantId: "123" }).error).toBeDefined();
    expect(adminTenantParamSchema.validate({ tenantId: "aaaaaaaa-0000-0000-0000-000000000001" }).error).toBeUndefined();
  });
  it("coerces numeric strings from the query string", () => {
    expect(adminListQuerySchema.validate({ page: "2", limit: "10" }).value).toMatchObject({ page: 2, limit: 10 });
  });
});
