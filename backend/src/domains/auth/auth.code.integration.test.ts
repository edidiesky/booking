import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import request from "supertest";
import { query, queryOne } from "@booking/shared";
import redisClient from "../../config/redis";
import buildApp from "../../__tests__/integration/helpers/buildApp";
import { seedUser, seedTenant } from "../../__tests__/integration/helpers/seeders";
import { publishNotifyAuthOtp } from "../../messaging/publisher";
import { makeGuestToken } from "../../__tests__/setup/fixtures";

const app = buildApp();
const otpMock = publishNotifyAuthOtp as unknown as jest.Mock;

const freshEmail = () => `code-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;

async function requestCode(email: string, intent: "guest" | "host" = "guest") {
  return request(app).post("/api/v1/auth/code/request").send({ email, intent });
}

/** The code only exists in the outgoing notification, so read it from there. */
function lastCodeFor(email: string): string {
  const call = [...otpMock.mock.calls]
    .reverse()
    .find(([payload]) => (payload as { email: string }).email === email);
  if (!call) throw new Error(`No code was published for ${email}`);
  return (call[0] as { otp: string }).otp;
}

async function clearThrottle(email: string) {
  const keys = await redisClient.keys("auth-code-*");
  if (keys.length) await redisClient.del(...keys);
  void email;
}

beforeEach(() => otpMock.mockClear());

describe("POST /api/v1/auth/code/request", () => {
  it("202s and publishes a 6 digit code", async () => {
    const email = freshEmail();
    const res = await requestCode(email);
    expect(res.status).toBe(202);
    expect(lastCodeFor(email)).toMatch(/^\d{6}$/);
  });

  it("returns the same response for a known and an unknown email", async () => {
    const known = await seedUser();
    const a = await requestCode(known.email);
    const b = await requestCode(freshEmail());
    expect(a.status).toBe(b.status);
    expect(a.body).toEqual(b.body);
  });

  it("rejects a bad intent and a bad email", async () => {
    expect((await requestCode(freshEmail(), "admin" as "guest")).status).toBe(400);
    expect((await requestCode("nope")).status).toBe(400);
  });

  it("throttles a second request inside the cooldown without sending", async () => {
    const email = freshEmail();
    await requestCode(email);
    otpMock.mockClear();
    const res = await requestCode(email);
    expect(res.status).toBe(202);
    expect(otpMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/auth/code/verify", () => {
  it("creates a guest with profile and guest role on first sign in", async () => {
    const email = freshEmail();
    await requestCode(email);
    const code = lastCodeFor(email);

    const res = await request(app).post("/api/v1/auth/code/verify").send({ email, code });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.user.userType).toBe("guest");

    const user = await queryOne<{ id: string; is_email_verified: boolean }>(
      `SELECT id, is_email_verified FROM users WHERE email = $1`,
      [email],
    );
    expect(user?.is_email_verified).toBe(true);
    const profile = await queryOne(`SELECT 1 FROM profiles WHERE user_id = $1`, [user!.id]);
    expect(profile).not.toBeNull();
    const role = await queryOne(
      `SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = $1 AND r.slug = 'guest' AND ur.tenant_id IS NULL`,
      [user!.id],
    );
    expect(role).not.toBeNull();
  });

  it("signs an existing user in without creating a second row", async () => {
    const existing = await seedUser();
    await requestCode(existing.email);
    const res = await request(app)
      .post("/api/v1/auth/code/verify")
      .send({ email: existing.email, code: lastCodeFor(existing.email) });
    expect(res.status).toBe(200);
    expect(res.body.data.user.id).toBe(existing.id);
    const rows = await query(`SELECT id FROM users WHERE email = $1`, [existing.email]);
    expect(rows).toHaveLength(1);
  });

  it("answers 400 with attempts left, then 410 after the cap, even for the right code", async () => {
    const email = freshEmail();
    await requestCode(email);
    const code = lastCodeFor(email);
    const wrong = code === "000000" ? "111111" : "000000";

    const first = await request(app).post("/api/v1/auth/code/verify").send({ email, code: wrong });
    expect(first.status).toBe(400);
    expect(first.body.message).toMatch(/4 attempts left/);

    for (let i = 0; i < 3; i++) {
      await request(app).post("/api/v1/auth/code/verify").send({ email, code: wrong });
    }
    const locked = await request(app).post("/api/v1/auth/code/verify").send({ email, code: wrong });
    expect(locked.status).toBe(410);

    const right = await request(app).post("/api/v1/auth/code/verify").send({ email, code });
    expect(right.status).toBe(410);
  });

  it("does not allow a code to be used twice", async () => {
    const email = freshEmail();
    await requestCode(email);
    const code = lastCodeFor(email);
    expect((await request(app).post("/api/v1/auth/code/verify").send({ email, code })).status).toBe(200);
    expect((await request(app).post("/api/v1/auth/code/verify").send({ email, code })).status).toBe(410);
  });

  it("rejects malformed codes before touching Redis", async () => {
    const res = await request(app)
      .post("/api/v1/auth/code/verify")
      .send({ email: freshEmail(), code: "12ab56" });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/v1/auth/host/setup", () => {
  async function guestToken() {
    const user = await seedUser();
    return { user, token: makeGuestToken(user.id as Parameters<typeof makeGuestToken>[0]) };
  }

  it("401s without a token", async () => {
    const res = await request(app)
      .post("/api/v1/auth/host/setup")
      .send({ tenantName: "Acme", tenantSlug: "acme-x" });
    expect(res.status).toBe(401);
  });

  it("upgrades a guest in place and returns host tokens", async () => {
    const { user, token } = await guestToken();
    const slug = `acme-${Date.now()}`;

    const res = await request(app)
      .post("/api/v1/auth/host/setup")
      .set("Authorization", `Bearer ${token}`)
      .send({ tenantName: "Acme Stays", tenantSlug: slug, platformFeePct: 0 });

    expect(res.status).toBe(201);
    expect(res.body.data.user.userType).toBe("host:admin");
    const tenantId = res.body.data.user.tenantId as string;

    const row = await queryOne<{ user_type: string; tenant_id: string }>(
      `SELECT user_type, tenant_id FROM users WHERE id = $1`,
      [user.id],
    );
    expect(row).toEqual({ user_type: "host:admin", tenant_id: tenantId });

    const tenant = await queryOne<{ platform_fee_pct: string; owner_user_id: string }>(
      `SELECT platform_fee_pct, owner_user_id FROM tenants WHERE id = $1`,
      [tenantId],
    );
    expect(Number(tenant!.platform_fee_pct)).toBe(10);
    expect(tenant!.owner_user_id).toBe(user.id);
  });

  it("409s when the user is already a host", async () => {
    const { token } = await guestToken();
    const slug = `acme-${Date.now()}`;
    const first = await request(app)
      .post("/api/v1/auth/host/setup")
      .set("Authorization", `Bearer ${token}`)
      .send({ tenantName: "One", tenantSlug: slug });
    expect(first.status).toBe(201);
    const second = await request(app)
      .post("/api/v1/auth/host/setup")
      .set("Authorization", `Bearer ${token}`)
      .send({ tenantName: "Two", tenantSlug: `${slug}-2` });
    expect(second.status).toBe(409);
  });

  it("409s when the slug belongs to another tenant", async () => {
    const taken = await seedTenant();
    const { token } = await guestToken();
    const slug = (await queryOne<{ slug: string }>(`SELECT slug FROM tenants WHERE id = $1`, [taken.id]))!.slug;
    const res = await request(app)
      .post("/api/v1/auth/host/setup")
      .set("Authorization", `Bearer ${token}`)
      .send({ tenantName: "Clash", tenantSlug: slug });
    expect(res.status).toBe(409);
  });

  it("creates only one tenant when two requests race", async () => {
    const { user, token } = await guestToken();
    const base = `race-${Date.now()}`;
    const send = (slug: string) =>
      request(app)
        .post("/api/v1/auth/host/setup")
        .set("Authorization", `Bearer ${token}`)
        .send({ tenantName: "Race", tenantSlug: slug });

    const results = await Promise.all([send(`${base}-a`), send(`${base}-b`)]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    const owned = await query(`SELECT id FROM tenants WHERE owner_user_id = $1`, [user.id]);
    expect(owned).toHaveLength(1);
  });
});

void clearThrottle;
