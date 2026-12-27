/**
 * Unit tests for AuthService.
 */
import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import bcrypt from "bcryptjs";
import redisClient from "../../config/redis";
import {
  AuthService,
  type LoginInput,
} from "./auth.service";
import {
  userRepository,
  type User,
} from "./auth.repository";
import type { UserStatus, UserType } from "../../types";
import { expectAppError } from "../../__tests__/helpers/expectAppError";
jest.mock("../../config/redis", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    set: jest.fn().mockResolvedValue("OK" as never),
    del: jest.fn().mockResolvedValue(1 as never),
    incr: jest.fn().mockResolvedValue(1 as never),
    expire: jest.fn().mockResolvedValue(1 as never),
  },
}));
const mockRedis = redisClient as unknown as Record<
  "get" | "set" | "del" | "incr" | "expire",
  jest.Mock<(...args: unknown[]) => Promise<unknown>>
>;
jest.mock("bcryptjs");
jest.mock("jsonwebtoken", () => ({
  sign: jest.fn(() => "signed.access.token"),
  verify: jest.fn(),
  decode: jest.fn(() => null),
}));
jest.mock("nanoid", () => ({ nanoid: jest.fn(() => "nano-id-fixed") }));
jest.mock("uuid", () => ({ v4: jest.fn(() => "uuid-fixed") }));

jest.mock("./auth.repository", () => ({
  userRepository: {
    emailExists: jest.fn(),
    findByEmail: jest.fn(),
    findById: jest.fn(),
    findByIdWithSecrets: jest.fn(),
    create: jest.fn(),
    updateById: jest.fn(),
    promoteGuestToHost: jest.fn(),
  },
}));

jest.mock("../profile/profile.repository", () => ({
  profileRepository: {
    create: jest.fn().mockResolvedValue(undefined as never),
  },
}));

jest.mock("../tenant/tenant.repository", () => ({
  tenantRepository: {
    findById: jest.fn(),
    create: jest.fn(),
    slugExists: jest.fn(),
    findBySubdomain: jest.fn(),
  },
}));

jest.mock("../audit/audit.repository", () => ({
  auditRepository: {
    log: jest.fn().mockResolvedValue(undefined as never),
  },
}));

jest.mock("../audit/auditEvent.repository", () => ({
  auditEventRepository: {
    record: jest.fn().mockResolvedValue(undefined as never),
  },
}));

jest.mock("../role/role.repository", () => ({
  roleRepository: {
    findBySlug: jest.fn().mockResolvedValue({ id: "role-1" } as never),
  },
}));

jest.mock("../session/session.repository", () => ({
  sessionRepository: {
    create: jest.fn().mockResolvedValue({ id: "session-1" } as never),
  },
}));

jest.mock("./idleTracking.repository", () => ({
  idleTrackingRepository: { start: jest.fn() },
}));

jest.mock("./sessionVersion.repository", () => ({
  sessionVersionRepository: {
    get: jest.fn().mockResolvedValue(0 as never),
    bump: jest.fn().mockResolvedValue(undefined as never),
  },
}));

jest.mock("./authCode", () => ({
  ...jest.requireActual<object>("./authCode"),
  issueAuthCode: jest.fn(),
  verifyAuthCode: jest.fn(),
}));

jest.mock("../tenant/tenant.service", () => ({
  tenantService: {
    resolveAndClaimSubdomain: jest.fn().mockResolvedValue("acme" as never),
  },
}));

jest.mock("../user-role/user-role.repository", () => ({
  userRoleRepository: {
    assign: jest.fn().mockResolvedValue(undefined as never),
  },
}));

jest.mock("@booking/shared", () => ({
  withTransaction: jest.fn(async (fn: (client: object) => Promise<unknown>) =>
    fn({ query: jest.fn() }),
  ),
}));

jest.mock("../../messaging/publisher", () => ({
  publishNotifyAuthOtp: jest.fn().mockResolvedValue(undefined as never),
  publishNotifyAuthPasswordRequestResetPayload: jest
    .fn()
    .mockResolvedValue(undefined as never),
  publishNotifyAuthRegistered: jest.fn().mockResolvedValue(undefined as never),
}));

jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

jest.mock("../../context/requestContext", () => ({
  requestContext: { get: jest.fn().mockReturnValue({ requestId: "req-1" }) },
}));

jest.mock("otplib", () => ({
  authenticator: {
    generateSecret: jest.fn(() => "SECRET"),
    keyuri: jest.fn(() => "otpauth://totp/test"),
    verify: jest.fn(),
  },
}));

jest.mock("qrcode", () => ({
  toDataURL: jest.fn().mockResolvedValue("data:image/png;base64,xxx" as never),
}));

const mockedBcrypt = bcrypt as jest.Mocked<typeof bcrypt>;
const mockedUserRepo = userRepository as jest.Mocked<typeof userRepository>;

process.env.JWT_SECRET = "test-jwt-secret";
process.env.NODE_ENV = "test";

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: "user-1",
    email: "guest@test.com",
    password_hash: "$2b$12$hashedpassword",
    first_name: "Jane",
    last_name: "Doe",
    user_type: "guest" as UserType,
    status: "active" as UserStatus,
    is_email_verified: true,
    is_phone_verified: false,
    two_factor_enabled: false,
    login_with_pin_enabled: false,
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}

describe("AuthService – critical paths", () => {
  let service: AuthService;

  beforeEach(() => {
    {jest.clearAllMocks()};
    service = new AuthService();
    mockedBcrypt.hash.mockResolvedValue("$2b$12$hashed" as never);
    mockedBcrypt.compare.mockResolvedValue(true as never);
  });

  describe("login", () => {
    const input: LoginInput = {
      email: "guest@test.com",
      password: "Password1!",
    };

    it("issues email OTP challenge without 2FA", async () => {
      mockedUserRepo.findByEmail.mockResolvedValue(makeUser() as never);
      const result = await service.login(input);
      expect(result).toMatchObject({
        emailOtpRequired: true,
        method: "email",
      });
    });

    it.each([
      { name: "an unknown email", user: null, passwordMatches: true },
      { name: "a wrong password", user: makeUser(), passwordMatches: false },
    ])("gives the same 401 for $name", async ({ user, passwordMatches }) => {
      mockedUserRepo.findByEmail.mockResolvedValue(user as never);
      mockedBcrypt.compare.mockResolvedValue(passwordMatches as never);
      await expectAppError(service.login(input), 401, /Invalid email or password/i);
    });

    it.each([
      { name: "a suspended account", overrides: { status: "suspended" }, message: /suspended/i },
      { name: "an inactive account", overrides: { status: "inactive" }, message: /inactive/i },
      { name: "an unverified email", overrides: { is_email_verified: false }, message: /verify your email/i },
    ])("rejects $name", async ({ overrides, message }) => {
      mockedUserRepo.findByEmail.mockResolvedValue(makeUser(overrides as never) as never);
      await expectAppError(service.login(input), 403, message);
    });

  });

  describe("verifyLoginEmailOtp", () => {
    it("rejects when OTP key missing", async () => {
      mockRedis.get.mockResolvedValue(null as never);
      await expectAppError(
        service.verifyLoginEmailOtp("guest@test.com", "123456"),
        400,
        /expired/i,
      );
    });

    it("rejects when OTP does not match", async () => {
      mockRedis.get.mockResolvedValue(
        JSON.stringify({
          userId: "user-1",
          otpHash: "$2b$10$wrong",
        }) as never,
      );
      mockedBcrypt.compare.mockResolvedValue(false as never);
      await expectAppError(
        service.verifyLoginEmailOtp("guest@test.com", "000000"),
        400,
      );
    });

    it("returns tokens when OTP is valid", async () => {
      mockRedis.get.mockResolvedValue(
        JSON.stringify({
          userId: "user-1",
          otpHash: "$2b$10$validhash",
        }) as never,
      );
      mockedBcrypt.compare.mockResolvedValue(true as never);
      mockedUserRepo.findById.mockResolvedValue({
        id: "user-1",
        email: "guest@test.com",
        first_name: "Jane",
        last_name: "Doe",
        user_type: "guest",
        status: "active",
        is_email_verified: true,
        is_phone_verified: false,
        two_factor_enabled: false,
        login_with_pin_enabled: false,
        created_at: new Date(),
        updated_at: new Date(),
      } as never);

      const tokens = await service.verifyLoginEmailOtp(
        "guest@test.com",
        "123456",
      );
      expect(tokens.accessToken).toBeDefined();
      expect(tokens.refreshToken).toBeDefined();
      expect(tokens.user.id).toBe("user-1");
      expect(mockRedis.del).toHaveBeenCalledWith("login-otp:guest@test.com");
    });
  });

  describe("verifyLoginEmailOtp attempt cap", () => {
    it("burns the code after too many tries", async () => {
      mockRedis.get.mockResolvedValue(
        JSON.stringify({ userId: "user-1", otpHash: "$2b$10$x" }) as never,
      );
      mockRedis.incr.mockResolvedValue(6 as never);
      await expectAppError(
        service.verifyLoginEmailOtp("guest@test.com", "000000"),
        400,
        /Too many attempts/i,
      );
      expect(mockRedis.del).toHaveBeenCalledWith("login-otp:guest@test.com");
      expect(mockedBcrypt.compare).not.toHaveBeenCalled();
    });
  });

  describe("logout", () => {
    it("blocklists userId and deletes refresh token", async () => {
      await service.logout("user-1", "not.a.real.token", "refresh-token-abc");
      expect(mockRedis.set).toHaveBeenCalledWith(
        "blocklist:user-1",
        "1",
        "EX",
        expect.any(Number),
      );
      expect(mockRedis.del).toHaveBeenCalledWith("refresh:refresh-token-abc");
    });
  });
});
