import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { tenantService } from "./tenant.service";
import { tenantRepository } from "./tenant.repository";
import { redisClient, query } from "@booking/shared";

jest.mock("./tenant.repository", () => ({
  tenantRepository: { findById: jest.fn(), updateStatus: jest.fn(), findBySubdomain: jest.fn(), setSubdomain: jest.fn(), findByCustomDomain: jest.fn(), setPendingCustomDomain: jest.fn(), markCustomDomainFailed: jest.fn(), clearCustomDomain: jest.fn() },
}));
jest.mock("../audit/auditEvent.repository", () => ({
  auditEventRepository: { record: jest.fn() },
}));
jest.mock("../audit/audit.repository", () => ({
  auditRepository: { log: jest.fn(), listByTenant: jest.fn() },
}));
jest.mock("@booking/shared", () => ({
  withTransaction: jest.fn(async (fn: (c: object) => Promise<unknown>) => fn({})),
  query: jest.fn(),
  AppError: jest.requireActual<typeof import("../../utils/AppError")>("../../utils/AppError").AppError,
  requestContext: { get: jest.fn() },
  redisClient: { get: jest.fn(), set: jest.fn() },
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
jest.mock("../escrow/escrow.repository", () => ({ escrowRepository: {} }));
jest.mock("../property/property.repository", () => ({ propertyRepository: {} }));
jest.mock("../booking/booking.repository", () => ({ bookingRepository: {} }));
jest.mock("../review/review.repository", () => ({ reviewRepository: {} }));
jest.mock("../../utils/domainVerification", () => ({ verifyDomainCNAME: jest.fn(), verifyDomainTXT: jest.fn() }));
jest.mock("../../infra/providers/caddy.service", () => ({ caddyService: { registerRoute: jest.fn() } }));
jest.mock("nanoid", () => ({ nanoid: jest.fn(() => "token") }));
type Mocked = Record<string, jest.Mock<(...args: unknown[]) => Promise<unknown>>>;
const tenants = tenantRepository as unknown as Mocked;
const cache = redisClient as unknown as Mocked;
const db = query as unknown as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.CADDY_ADMIN_URL;
  tenants.findBySubdomain.mockResolvedValue(null);
  tenants.setSubdomain.mockResolvedValue({ id: "t-1" });
});

describe("tenantService lifecycle", () => {
  it.each(["suspend", "activate"] as const)("%s reports a missing tenant", async (action) => {
    tenants.updateStatus.mockResolvedValue(null);

    await expect(tenantService[action]("t-9", "a-1")).rejects.toMatchObject({ statusCode: 404 });
  });

  it.each([undefined, "suspended"])("hides the public profile when status is %s", async (status) => {
    tenants.findById.mockResolvedValue(status ? { id: "t-1", status } : null);

    await expect(tenantService.getPublicProfile("t-1")).rejects.toMatchObject({ statusCode: 404 });
    expect(db).not.toHaveBeenCalled();
  });
});

describe("tenantService domains", () => {
  it("normalises a requested subdomain", async () => {
    await tenantService.claimSubdomain("t-1", "  Ada's  Grand Hotel! ", "a-1");

    expect(tenants.setSubdomain).toHaveBeenCalledWith("t-1", "adas-grand-hotel", expect.anything());
  });

  it("suffixes a subdomain another tenant holds", async () => {
    tenants.findBySubdomain.mockResolvedValueOnce({ id: "t-2" });

    await tenantService.claimSubdomain("t-1", "ada", "a-1");

    expect(tenants.setSubdomain).toHaveBeenCalledWith("t-1", "ada-1", expect.anything());
  });

  it("rejects a name with nothing usable in it", async () => {
    await expect(tenantService.claimSubdomain("t-1", "!!!", "a-1")).rejects.toMatchObject({ statusCode: 400 });
  });

  it("refuses a custom domain owned by another tenant", async () => {
    tenants.findByCustomDomain.mockResolvedValue({ id: "t-2" });

    await expect(tenantService.addCustomDomain("t-1", " Stay.Example.com ", "a-1")).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(tenants.findByCustomDomain).toHaveBeenCalledWith("stay.example.com");
  });

  it("serves a cached subdomain without querying", async () => {
    cache.get.mockResolvedValue(JSON.stringify({ id: "t-1" }));

    await expect(tenantService.resolveBySubdomain("ada")).resolves.toEqual({ id: "t-1" });
    expect(tenants.findBySubdomain).not.toHaveBeenCalled();
  });
});
