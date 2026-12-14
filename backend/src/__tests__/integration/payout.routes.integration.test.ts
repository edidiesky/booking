import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import request from "supertest";
import { queryOne } from "@booking/shared";
import redisClient from "../../config/redis";
import buildApp from "./helpers/buildApp";
import { seedTenant, seedUser } from "./helpers/seeders";
import { makeGuestToken, makeJwt } from "../setup/fixtures";
import { paystackPayouts } from "../../domains/payout/paystackPayouts.client";

const app = buildApp();

const BANKS = [
  { name: "Access Bank", code: "044" },
  { name: "GTBank", code: "058" },
];

async function hostToken() {
  const tenant = await seedTenant();
  const user = await seedUser({ userType: "host:admin" });
  return { tenant, user, token: makeJwt({ userId: user.id, userType: "host:admin", tenantId: tenant.id }) };
}

beforeEach(async () => {
  jest.restoreAllMocks();
  await redisClient.del("payout:banks:ng");
  jest.spyOn(paystackPayouts, "listBanks").mockResolvedValue(BANKS);
  jest.spyOn(paystackPayouts, "resolveAccount").mockResolvedValue({ accountName: "ACME STAYS LTD" });
  jest.spyOn(paystackPayouts, "createRecipient").mockResolvedValue({ recipientCode: "RCP_test" });
});

describe("payout account routes", () => {
  it("401s without a token and 403s for a guest", async () => {
    expect((await request(app).get("/api/v1/payouts/account")).status).toBe(401);
    const res = await request(app)
      .get("/api/v1/payouts/account")
      .set("Authorization", `Bearer ${makeGuestToken()}`);
    expect(res.status).toBe(403);
  });

  it("returns null before an account is saved", async () => {
    const { token } = await hostToken();
    const res = await request(app).get("/api/v1/payouts/account").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toBeNull();
  });

  it("caches the bank list so the provider is called once", async () => {
    const { token } = await hostToken();
    await request(app).get("/api/v1/payouts/banks").set("Authorization", `Bearer ${token}`);
    await request(app).get("/api/v1/payouts/banks").set("Authorization", `Bearer ${token}`);
    expect(paystackPayouts.listBanks).toHaveBeenCalledTimes(1);
  });

  it("saves the account, stores only the last 4 digits and shows it in setup status", async () => {
    const { tenant, token } = await hostToken();

    const res = await request(app)
      .put("/api/v1/payouts/account")
      .set("Authorization", `Bearer ${token}`)
      .send({ bankCode: "058", accountNumber: "0123456789" });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ bankName: "GTBank", accountName: "ACME STAYS LTD", last4: "6789" });
    expect(JSON.stringify(res.body)).not.toContain("0123456789");

    const row = await queryOne<Record<string, string>>(
      `SELECT * FROM tenant_payout_accounts WHERE tenant_id = $1`,
      [tenant.id],
    );
    expect(row!.account_number_last4).toBe("6789");
    expect(Object.values(row!).some((v) => String(v).includes("0123456789"))).toBe(false);

    const status = await request(app).get("/api/v1/tenants/me/setup-status").set("Authorization", `Bearer ${token}`);
    expect(status.body.data.payouts).toBe(true);
  });

  it("replaces the account on a second save", async () => {
    const { tenant, token } = await hostToken();
    await request(app).put("/api/v1/payouts/account").set("Authorization", `Bearer ${token}`)
      .send({ bankCode: "058", accountNumber: "0123456789" });
    await request(app).put("/api/v1/payouts/account").set("Authorization", `Bearer ${token}`)
      .send({ bankCode: "044", accountNumber: "9876543210" });
    const row = await queryOne<{ bank_name: string; account_number_last4: string }>(
      `SELECT bank_name, account_number_last4 FROM tenant_payout_accounts WHERE tenant_id = $1`,
      [tenant.id],
    );
    expect(row).toEqual({ bank_name: "Access Bank", account_number_last4: "3210" });
  });

  it("rejects an unknown bank and a malformed account number", async () => {
    const { token } = await hostToken();
    const unknownBank = await request(app).put("/api/v1/payouts/account").set("Authorization", `Bearer ${token}`)
      .send({ bankCode: "999", accountNumber: "0123456789" });
    expect(unknownBank.status).toBe(400);
    const badNumber = await request(app).put("/api/v1/payouts/account").set("Authorization", `Bearer ${token}`)
      .send({ bankCode: "058", accountNumber: "123" });
    expect(badNumber.status).toBe(400);
    expect(paystackPayouts.createRecipient).not.toHaveBeenCalled();
  });

  it("does not leak one tenant's account to another", async () => {
    const a = await hostToken();
    const b = await hostToken();
    await request(app).put("/api/v1/payouts/account").set("Authorization", `Bearer ${a.token}`)
      .send({ bankCode: "058", accountNumber: "0123456789" });
    const res = await request(app).get("/api/v1/payouts/account").set("Authorization", `Bearer ${b.token}`);
    expect(res.body.data).toBeNull();
  });
});
