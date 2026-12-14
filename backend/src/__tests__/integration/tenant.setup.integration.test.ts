import { describe, it, expect } from "@jest/globals";
import request from "supertest";
import { query } from "@booking/shared";
import buildApp from "./helpers/buildApp";
import { seedTenant, seedUser, seedProperty } from "./helpers/seeders";
import { makeGuestToken, makeJwt } from "../setup/fixtures";

const app = buildApp();

describe("GET /api/v1/tenants/slug-available", () => {
  it("401s without a token", async () => {
    expect((await request(app).get("/api/v1/tenants/slug-available?slug=abc")).status).toBe(401);
  });

  it("says a free slug is available", async () => {
    const res = await request(app)
      .get(`/api/v1/tenants/slug-available?slug=free-${Date.now()}`)
      .set("Authorization", `Bearer ${makeGuestToken()}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ available: true });
  });

  it("flags a taken slug and suggests a free one", async () => {
    const t = await seedTenant();
    const [{ slug }] = await query<{ slug: string }>(`SELECT slug FROM tenants WHERE id = $1`, [t.id]);
    const res = await request(app)
      .get(`/api/v1/tenants/slug-available?slug=${slug}`)
      .set("Authorization", `Bearer ${makeGuestToken()}`);
    expect(res.body.data.available).toBe(false);
    expect(res.body.data.suggestion).toBe(`${slug}-1`);
  });

  it("rejects an invalid slug", async () => {
    const res = await request(app)
      .get("/api/v1/tenants/slug-available?slug=Bad_Slug")
      .set("Authorization", `Bearer ${makeGuestToken()}`);
    expect(res.status).toBe(400);
  });
});

describe("GET /api/v1/tenants/me/setup-status", () => {
  it("reflects property, payout and team progress for the caller's tenant only", async () => {
    const tenant = await seedTenant();
    const other = await seedTenant();
    const admin = await seedUser({ userType: "host:admin" });
    const token = makeJwt({ userId: admin.id, userType: "host:admin", tenantId: tenant.id });

    const empty = await request(app).get("/api/v1/tenants/me/setup-status").set("Authorization", `Bearer ${token}`);
    expect(empty.body.data).toEqual({ property: false, payouts: false, team: false });

    await seedProperty({ tenantId: other.id });
    const stillEmpty = await request(app).get("/api/v1/tenants/me/setup-status").set("Authorization", `Bearer ${token}`);
    expect(stillEmpty.body.data.property).toBe(false);

    await seedProperty({ tenantId: tenant.id });
    const withProperty = await request(app).get("/api/v1/tenants/me/setup-status").set("Authorization", `Bearer ${token}`);
    expect(withProperty.body.data.property).toBe(true);
  });
});
