import { describe, it, expect, jest, beforeEach } from "@jest/globals";

jest.mock("../../../config/redis", () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn() },
}));
jest.mock("../../../domains/audit/audit.repository", () => ({
  auditRepository: { log: jest.fn() },
}));
jest.mock("../../../domains/payout/payout.repository", () => ({
  payoutRepository: { findByTenant: jest.fn(), upsert: jest.fn() },
}));
jest.mock("../../../domains/payout/paystackPayouts.client", () => ({
  paystackPayouts: { listBanks: jest.fn(), resolveAccount: jest.fn(), createRecipient: jest.fn() },
}));

import redisClient from "../../../config/redis";
import { payoutService } from "../../../domains/payout/payout.service";
import { payoutRepository } from "../../../domains/payout/payout.repository";
import { paystackPayouts } from "../../../domains/payout/paystackPayouts.client";

const redis = redisClient as unknown as { get: jest.Mock<any>; set: jest.Mock<any> };
const client = paystackPayouts as unknown as Record<string, jest.Mock<any>>;
const repo = payoutRepository as unknown as Record<string, jest.Mock<any>>;

const BANKS = [{ name: "GTBank", code: "058" }];
const input = { tenantId: "t1", userId: "u1", bankCode: "058", accountNumber: "0123456789" };

beforeEach(() => {
  jest.resetAllMocks();
  redis.get.mockResolvedValue(null);
  client.listBanks.mockResolvedValue(BANKS);
  client.resolveAccount.mockResolvedValue({ accountName: "ACME" });
  client.createRecipient.mockResolvedValue({ recipientCode: "RCP_1" });
  repo.upsert.mockResolvedValue({
    bank_name: "GTBank", account_name: "ACME", account_number_last4: "6789", updated_at: new Date(),
  });
});

describe("payoutService.listBanks", () => {
  it("serves from cache without calling the provider", async () => {
    redis.get.mockResolvedValue(JSON.stringify(BANKS));
    expect(await payoutService.listBanks()).toEqual(BANKS);
    expect(client.listBanks).not.toHaveBeenCalled();
  });

  it("fills the cache with a 24h TTL on a miss", async () => {
    await payoutService.listBanks();
    expect(redis.set).toHaveBeenCalledWith("payout:banks:ng", JSON.stringify(BANKS), "EX", 86400);
  });
});

describe("payoutService.saveAccount", () => {
  it("never persists the full account number", async () => {
    await payoutService.saveAccount(input);
    const arg = repo.upsert.mock.calls[0][0] as { last4: string };
    expect(arg.last4).toBe("6789");
    expect(JSON.stringify(arg)).not.toContain("0123456789");
  });

  it("rejects an unknown bank before any provider call", async () => {
    await expect(payoutService.saveAccount({ ...input, bankCode: "999" })).rejects.toMatchObject({ statusCode: 400 });
    expect(client.resolveAccount).not.toHaveBeenCalled();
  });

  it("does not write when the account cannot be resolved", async () => {
    client.resolveAccount.mockRejectedValue(new Error("bad account"));
    await expect(payoutService.saveAccount(input)).rejects.toThrow("bad account");
    expect(repo.upsert).not.toHaveBeenCalled();
  });
});
