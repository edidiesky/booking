import { describe, it, expect, jest } from "@jest/globals";
import { publishNotifyAuthOtp } from "../../messaging/publisher";
import request from "supertest";
import { seedUser } from "../../__tests__/integration/helpers/seeders";
import buildApp from "../../__tests__/integration/helpers/buildApp";
import { makeGuestToken } from "../../__tests__/setup/fixtures";

const app = buildApp();
const SEED_PASSWORD = "TestPass123!";


describe("removed legacy routes", () => {
  it.each([
    ["POST", "/api/v1/auth/register/guest"],
    ["POST", "/api/v1/auth/register/host"],
    ["POST", "/api/v1/auth/onboarding/initiate"],
    ["POST", "/api/v1/auth/onboarding/confirm"],
    ["POST", "/api/v1/auth/onboarding/resend"],
  ])("%s %s no longer exists", async (_method, path) => {
    const res = await request(app).post(path).send({});
    expect(res.status).toBe(404);
  });
});

describe("POST /api/v1/auth/login", () => {
  describe("Happy Path", () => {
    /**
     * 1. It returns tokens after password plus emailed code
     */

    it("returns tokens once the emailed code is confirmed", async () => {
      const user = await seedUser();

      const challenge = await request(app).post("/api/v1/auth/login").send({
        email: user.email,
        password: SEED_PASSWORD,
      });
      expect(challenge.body.data).toMatchObject({ emailOtpRequired: true });

      const { otp } = jest.mocked(publishNotifyAuthOtp).mock.calls[0][0];
      const res = await request(app)
        .post("/api/v1/auth/login/verify-email-otp")
        .send({ email: user.email, code: otp });

      expect(res.status).toBe(200);
      expect(res.body.data.accessToken).toBeDefined();
    });
  });

  describe("Edge Cases", () => {
    /**
     * 1. It 401s against real bcrypt comparison when the password is wrong, not just a mock rejection
     */

    it("401s against real bcrypt comparison when the password is wrong, not just a mock rejection", async () => {
      const user = await seedUser();

      const res = await request(app).post("/api/v1/auth/login").send({
        email: user.email,
        password: "TotallyWrongPassword1!",
      });

      expect(res.status).toBe(401);
    });
  });

  describe("Failure Path", () => {
    /**
     * 1. It 401s for an email with no matching row at all, not a validation-layer rejection
     */

    it("401s for an email with no matching row at all, not a validation-layer rejection", async () => {
      const res = await request(app).post("/api/v1/auth/login").send({
        email: "nobody-registered-this@example.com",
        password: "AnyPassword1!",
      });

      expect(res.status).toBe(401);
    });
  });
});

describe("GET /api/v1/auth/me", () => {
  describe("Happy Path", () => {
    /**
     * 1. It returns the token's real claims for a valid guest token
     */

    it("returns the token's real claims for a valid guest token", async () => {
      const token = makeGuestToken();

      const res = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.userType).toBe("guest");
    });
  });

  describe("Edge Cases", () => {
    /**
     * 1. It 401s against real JWT verification for a malformed, non-JWT bearer token
     */

    it("401s against real JWT verification for a malformed, non-JWT bearer token", async () => {
      const res = await request(app).get("/api/v1/auth/me").set("Authorization", "Bearer not-a-real-jwt");

      expect(res.status).toBe(401);
    });
  });

  describe("Failure Path", () => {
    /**
     * 1. It 401s with no Authorization header at all
     */

    it("401s with no Authorization header at all", async () => {
      const res = await request(app).get("/api/v1/auth/me");

      expect(res.status).toBe(401);
    });
  });
});