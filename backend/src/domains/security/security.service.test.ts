import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { securityService } from "./security.service";
import { userRepository } from "../auth/auth.repository";
import bcrypt from "bcryptjs";
import redisClient from "../../config/redis";

jest.mock("../auth/auth.repository", () => ({
  userRepository: { findById: jest.fn(), findByIdWithSecrets: jest.fn(), updateById: jest.fn() },
}));
jest.mock("../audit/auditEvent.repository", () => ({
  auditEventRepository: { record: jest.fn() },
}));
jest.mock("bcryptjs", () => ({ __esModule: true, default: { hash: jest.fn(), compare: jest.fn() } }));
jest.mock("../../config/redis", () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), del: jest.fn(), ttl: jest.fn() },
}));
jest.mock("../../infra/providers/notification.dispatcher", () => ({ getDispatcher: jest.fn() }));
jest.mock("../../messaging/publisher", () => ({ publishNotifyAuthOtp: jest.fn() }));
jest.mock("uuid", () => ({ v4: jest.fn(() => "uuid-1") }));
jest.mock("@booking/shared", () => ({ withTransaction: jest.fn(async (fn: (c: object) => Promise<unknown>) => fn({})) }));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));
jest.mock("../../context/requestContext", () => ({ requestContext: { get: jest.fn() } }));
type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const users = userRepository as unknown as Mocked;
const redis = redisClient as unknown as Mocked;
const crypt = bcrypt as unknown as Mocked;
const user = { id: "u-1", email: "a@test.com", tenant_id: "t-1", pin_hash: "old", password_hash: "pw", phone: null };
const stored = (attempts: number) => JSON.stringify({ codeHash: "h", attempts });

beforeEach(() => {
  jest.clearAllMocks();
  users.findByIdWithSecrets.mockResolvedValue({ ...user });
  crypt.hash.mockResolvedValue("new-hash");
  crypt.compare.mockResolvedValue(true);
  redis.get.mockResolvedValue(stored(0));
  redis.ttl.mockResolvedValue(120);
});

describe("securityService PIN", () => {
  it.each(["123", "1234567", "12a4"])("rejects the PIN %s", async (pin) => {
    await expect(securityService.setPin("u-1", { pin })).rejects.toMatchObject({ statusCode: 400 });
    expect(users.updateById).not.toHaveBeenCalled();
  });

  it("does not overwrite an existing PIN through setPin", async () => {
    await expect(securityService.setPin("u-1", { pin: "1234" })).rejects.toMatchObject({ statusCode: 400 });
  });

  it.each([
    { name: "changePin", run: () => securityService.changePin("u-1", { currentPin: "0000", newPin: "1234" }) },
    { name: "resetPin", run: () => securityService.resetPin("u-1", { password: "nope", newPin: "1234" }) },
  ])("$name refuses a wrong secret", async ({ run }) => {
    crypt.compare.mockResolvedValue(false);

    await expect(run()).rejects.toMatchObject({ statusCode: 401 });
    expect(users.updateById).not.toHaveBeenCalled();
  });

  it("will not enable PIN login without a PIN", async () => {
    users.findByIdWithSecrets.mockResolvedValue({ ...user, pin_hash: null });

    await expect(securityService.setLoginWithPin("u-1", true)).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("securityService OTP", () => {
  const verify = (purpose: string) => securityService.verifyOtp("u-1", purpose, { code: "123456" });

  it("counts a wrong code and keeps the remaining lifetime", async () => {
    crypt.compare.mockResolvedValue(false);

    await expect(verify("email_verify")).rejects.toMatchObject({ statusCode: 401 });
    expect(redis.set).toHaveBeenCalledWith("otp:u-1:email_verify", stored(1), "EX", 120);
  });

  it("burns the code after five attempts", async () => {
    redis.get.mockResolvedValue(stored(5));

    await expect(verify("email_verify")).rejects.toMatchObject({ statusCode: 429 });
    expect(redis.del).toHaveBeenCalledWith("otp:u-1:email_verify");
  });

  it("marks the email verified and consumes the code", async () => {
    await verify("email_verify");

    expect(redis.del).toHaveBeenCalledWith("otp:u-1:email_verify");
    expect(users.updateById).toHaveBeenCalledWith("u-1", { is_email_verified: true }, expect.anything());
  });

  it("CURRENT BUG: two_factor_enable consumes a valid code and then fails", async () => {
    await expect(verify("two_factor_enable")).rejects.toMatchObject({ statusCode: 400 });
    expect(redis.del).toHaveBeenCalled();
  });

  it("needs a phone number for SMS verification", async () => {
    await expect(securityService.requestOtp("u-1", "phone_verify")).rejects.toMatchObject({ statusCode: 400 });
  });
});
