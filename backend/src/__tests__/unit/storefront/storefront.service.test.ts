import { describe, it, expect, jest, beforeEach } from "@jest/globals";

const redis = { get: jest.fn<any>(), set: jest.fn<any>(), del: jest.fn<any>() };
const fakeClient = {};

jest.mock("@booking/shared", () => ({
  AppError: {
    conflict: (m: string) => Object.assign(new Error(m), { status: 409 }),
    badRequest: (m: string) => Object.assign(new Error(m), { status: 400 }),
    notFound: (m: string) => Object.assign(new Error(m), { status: 404 }),
  },
  redisClient: redis,
  requestContext: { get: () => ({ requestId: "req-1" }) },
  withTransaction: (fn: (c: unknown) => unknown) => fn(fakeClient),
}));

jest.mock("../../../domains/storefront/storefront.repository", () => ({
  storefrontRepository: {
    findBySubdomain: jest.fn(),
    findByVerifiedCustomDomain: jest.fn(),
    findDraft: jest.fn(),
    findLiveVersion: jest.fn(),
    insertDraft: jest.fn(),
    updateDraft: jest.fn(),
    lockDraft: jest.fn(),
    nextVersion: jest.fn(),
    clearLive: jest.fn(),
    insertLiveVersion: jest.fn(),
    setLive: jest.fn(),
    listVersions: jest.fn(),
  },
}));
jest.mock("../../../domains/tenant/tenant.repository", () => ({
  tenantRepository: { findById: jest.fn() },
}));
jest.mock("../../../domains/audit/auditEvent.repository", () => ({
  auditEventRepository: { record: jest.fn() },
}));

import { storefrontService, normalizeHost } from "../../../domains/storefront/storefront.service";
import { storefrontRepository as repo } from "../../../domains/storefront/storefront.repository";
import { tenantRepository } from "../../../domains/tenant/tenant.repository";
import { DEFAULT_STOREFRONT_CONFIG } from "../../../domains/storefront/storefront.schema";

const m = <T>(fn: unknown) => fn as jest.Mock<any>;
const row = (config: unknown = null) => ({
  id: "t1", name: "Acme Stays", avatar_url: null, bio: null, city: "Lagos", config,
});

beforeEach(() => {
  jest.resetAllMocks();
  process.env.PLATFORM_DOMAIN = "bukkings.space";
  redis.get.mockResolvedValue(null);
});

describe("normalizeHost", () => {
  it("lowercases and strips port and trailing dot", () => {
    expect(normalizeHost(" Acme.Bukkings.Space.:3000 ")).toBe("acme.bukkings.space");
  });
});

describe("resolveByHost", () => {
  it("resolves a platform subdomain", async () => {
    m(repo.findBySubdomain).mockResolvedValue(row());
    const res = await storefrontService.resolveByHost("acme.bukkings.space");
    expect(repo.findBySubdomain).toHaveBeenCalledWith("acme");
    expect(res?.tenantName).toBe("Acme Stays");
    expect(res?.config).toEqual(DEFAULT_STOREFRONT_CONFIG);
  });

  it("returns the live config when one exists", async () => {
    const live = { ...DEFAULT_STOREFRONT_CONFIG, headline: "Hello" };
    m(repo.findBySubdomain).mockResolvedValue(row(live));
    const res = await storefrontService.resolveByHost("acme.bukkings.space");
    expect(res?.config.headline).toBe("Hello");
  });

  it("resolves a verified custom domain", async () => {
    m(repo.findByVerifiedCustomDomain).mockResolvedValue(row());
    const res = await storefrontService.resolveByHost("Stays.Acme.com:443");
    expect(repo.findByVerifiedCustomDomain).toHaveBeenCalledWith("stays.acme.com");
    expect(res?.tenantId).toBe("t1");
  });

  it("rejects multi-level platform subdomains without touching the DB", async () => {
    expect(await storefrontService.resolveByHost("a.b.bukkings.space")).toBeNull();
    expect(repo.findBySubdomain).not.toHaveBeenCalled();
  });

  it("caches misses briefly", async () => {
    m(repo.findByVerifiedCustomDomain).mockResolvedValue(null);
    expect(await storefrontService.resolveByHost("nobody.example")).toBeNull();
    expect(redis.set).toHaveBeenCalledWith("storefront:host:nobody.example", "__none__", "EX", 30);
  });

  it("serves from cache and skips the DB", async () => {
    redis.get.mockResolvedValue(JSON.stringify({ tenantId: "t9" }));
    const res = await storefrontService.resolveByHost("acme.bukkings.space");
    expect(res?.tenantId).toBe("t9");
    expect(repo.findBySubdomain).not.toHaveBeenCalled();
  });

  it("returns null on a cached miss", async () => {
    redis.get.mockResolvedValue("__none__");
    expect(await storefrontService.resolveByHost("x.bukkings.space")).toBeNull();
  });
});

describe("saveDraft", () => {
  it("inserts on rev 0 and updates otherwise", async () => {
    m(repo.insertDraft).mockResolvedValue({ config: DEFAULT_STOREFRONT_CONFIG, rev: 1 });
    m(repo.updateDraft).mockResolvedValue({ config: DEFAULT_STOREFRONT_CONFIG, rev: 4 });
    expect((await storefrontService.saveDraft("t1", "u1", DEFAULT_STOREFRONT_CONFIG, 0)).rev).toBe(1);
    expect((await storefrontService.saveDraft("t1", "u1", DEFAULT_STOREFRONT_CONFIG, 3)).rev).toBe(4);
  });

  it("conflicts when the rev is stale", async () => {
    m(repo.updateDraft).mockResolvedValue(null);
    await expect(
      storefrontService.saveDraft("t1", "u1", DEFAULT_STOREFRONT_CONFIG, 2),
    ).rejects.toThrow(/changed elsewhere/);
  });
});

describe("publish", () => {
  it("publishes, audits and invalidates both host caches", async () => {
    m(repo.lockDraft).mockResolvedValue({ config: DEFAULT_STOREFRONT_CONFIG, rev: 5 });
    m(repo.nextVersion).mockResolvedValue(3);
    m(tenantRepository.findById).mockResolvedValue({ subdomain: "acme", custom_domain: "stays.acme.com" });

    const res = await storefrontService.publish("t1", "u1", 5);

    expect(res.version).toBe(3);
    expect(repo.clearLive).toHaveBeenCalledWith("t1", fakeClient);
    expect(repo.insertLiveVersion).toHaveBeenCalledWith(
      expect.objectContaining({ version: 3, sourceRev: 5 }),
      fakeClient,
    );
    expect(redis.del).toHaveBeenCalledWith(
      "storefront:host:acme.bukkings.space",
      "storefront:host:stays.acme.com",
    );
  });

  it("refuses to publish a stale rev", async () => {
    m(repo.lockDraft).mockResolvedValue({ config: DEFAULT_STOREFRONT_CONFIG, rev: 6 });
    await expect(storefrontService.publish("t1", "u1", 5)).rejects.toThrow(/changed elsewhere/);
    expect(repo.insertLiveVersion).not.toHaveBeenCalled();
  });

  it("refuses when there is no draft", async () => {
    m(repo.lockDraft).mockResolvedValue(null);
    await expect(storefrontService.publish("t1", "u1", 1)).rejects.toThrow(/Nothing to publish/);
  });
});

describe("rollback", () => {
  it("fails for an unknown version", async () => {
    m(repo.setLive).mockResolvedValue(false);
    await expect(storefrontService.rollback("t1", "u1", 99)).rejects.toThrow(/Version not found/);
  });
});

describe("getEditorState", () => {
  it("flags unpublished changes", async () => {
    m(repo.findDraft).mockResolvedValue({ config: DEFAULT_STOREFRONT_CONFIG, rev: 4 });
    m(repo.findLiveVersion).mockResolvedValue({ version: 2, source_rev: 3 });
    expect((await storefrontService.getEditorState("t1")).hasUnpublishedChanges).toBe(true);
    m(repo.findLiveVersion).mockResolvedValue({ version: 2, source_rev: 4 });
    expect((await storefrontService.getEditorState("t1")).hasUnpublishedChanges).toBe(false);
  });

  it("returns defaults for a tenant that never edited", async () => {
    m(repo.findDraft).mockResolvedValue(null);
    m(repo.findLiveVersion).mockResolvedValue(null);
    const s = await storefrontService.getEditorState("t1");
    expect(s).toMatchObject({ rev: 0, liveVersion: null, hasUnpublishedChanges: false });
  });
});
