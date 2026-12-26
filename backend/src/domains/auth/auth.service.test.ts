/**
 * Unit tests for AuthService.
 */
import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import bcrypt from "bcryptjs";
import redisClient from "../../config/redis";
import {
  AuthService,
  type InitiateOnboardingInput,
  type ConfirmEmailInput,
  type RegisterGuestInput,
  type LoginInput,
} from "./auth.service";
import {
  userRepository,
  type User,
} from "./auth.repository";
import { roleRepository } from "../role/role.repository";
import type { UserStatus, UserType } from "../../types";
import { expectAppError } from "../../__tests__/helpers/expectAppError";
jest.mock("bcryptjs");
jest.mock("jsonwebtoken", () => ({
  sign: jest.fn(() => "signed.access.token"),
  verify: jest.fn(),
  decode: jest.fn(() => null),
}));
jest.mock("nanoid", () => ({ nanoid: jest.fn(() => "nano-id-fixed") }));
jest.mock("uuid", () => ({ v4: jest.fn(() => "uuid-fixed") }));

jest.mock("../../config/redis", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    set: jest.fn(async () => "OK"),
    del: jest.fn(async () => 1),
    incr: jest.fn(async () => 1),
  },
}));

jest.mock("../session/session.repository", () => ({
  sessionRepository: { create: jest.fn(async () => ({ id: "session-1" })), revoke: jest.fn() },
}));
jest.mock("./idleTracking.repository", () => ({ idleTrackingRepository: { start: jest.fn() } }));
jest.mock("./sessionVersion.repository", () => ({
  sessionVersionRepository: { get: jest.fn(async () => 0), bump: jest.fn() },
}));
jest.mock("../tenant/tenant.service", () => ({ tenantService: {} }));
jest.mock("../../utils/instrumentService", () => ({ instrumentService: (s: unknown) => s }));
jest.mock("../../utils/metrics", () => ({ measureAuthOp: jest.fn() }));

jest.mock("./auth.repository", () => ({
  userRepository: {
    emailExists: jest.fn(),
    findByEmail: jest.fn(),
    findById: jest.fn(),
    findByIdWithSecrets: jest.fn(),
    create: jest.fn(),
    updateById: jest.fn(),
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
  roleRepository: { findBySlug: jest.fn() },
}));

jest.mock("../user-role/user-role.repository", () => ({
  userRoleRepository: {
    assign: jest.fn().mockResolvedValue(undefined as never),
  },
}));

jest.mock("@booking/shared", () => ({
  withTransaction: jest.fn(async (fn: (client: object) => Promise<unknown>) =>
    fn({}),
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

const redisMock = redisClient as unknown as Record<string, jest.Mock<(...args: any[]) => any>>;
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

interface OnboardingState {
  step: "email_sent" | "email_verified" | "complete";
  passwordHash: string;
  token?: string;
  tokenExpiresAt?: number;
}

function makeOnboardingState(
  overrides: Partial<OnboardingState> = {},
): OnboardingState {
  return {
    step: "email_sent",
    passwordHash: "$2b$12$hashed",
    token: "123456",
    tokenExpiresAt: Date.now() + 15 * 60 * 1000,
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

  describe("initiateOnboarding", () => {
    const input: InitiateOnboardingInput = {
      email: "New@Test.com",
      password: "Password1!",
    };

    it("hashes password, stores onboarding state, returns OTP message", async () => {
      mockedUserRepo.emailExists.mockResolvedValue(false as never);
      const result = await service.initiateOnboarding(input);
      expect(mockedUserRepo.emailExists).toHaveBeenCalledWith("new@test.com");
      expect(mockedBcrypt.hash).toHaveBeenCalledWith("Password1!", 12);
      expect(redisMock.set).toHaveBeenCalledWith(
        "onboarding:new@test.com",
        expect.stringContaining('"step":"email_sent"'),
        "EX",
        expect.any(Number),
      );
      expect(result.message).toMatch(/OTP sent/i);
    });

    it("rejects when email already exists", async () => {
      mockedUserRepo.emailExists.mockResolvedValue(true as never);
      await expectAppError(
        service.initiateOnboarding(input),
        409,
        /already exists/i,
      );
      expect(redisMock.set).not.toHaveBeenCalled();
    });
  });

  describe("confirmEmail", () => {
    const input: ConfirmEmailInput = {
      email: "guest@test.com",
      token: "123456",
    };

    it("marks step email_verified when OTP is valid", async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify(makeOnboardingState({ token: "123456" })) as never,
      );
      await service.confirmEmail(input);
      expect(redisMock.set).toHaveBeenCalledWith(
        "onboarding:guest@test.com",
        expect.stringContaining('"step":"email_verified"'),
        "EX",
        expect.any(Number),
      );
    });

    it("rejects when no onboarding session exists", async () => {
      redisMock.get.mockResolvedValue(null as never);
      await expectAppError(
        service.confirmEmail(input),
        400,
        /No onboarding session/i,
      );
    });

    it.each([
      { name: "does not match", token: "999999", ageMs: -60_000, message: /not valid/i },
      { name: "has expired", token: "123456", ageMs: 1_000, message: /expired/i },
    ])("rejects when the OTP $name", async ({ token, ageMs, message }) => {
      redisMock.get.mockResolvedValue(
        JSON.stringify(makeOnboardingState({ token, tokenExpiresAt: Date.now() - ageMs })) as never,
      );
      await expectAppError(service.confirmEmail(input), 400, message);
    });

  });

  describe("registerGuest", () => {
    const input: RegisterGuestInput = {
      email: "guest@test.com",
      firstName: "Jane",
      lastName: "Doe",
    };

    it("creates user when email verified in onboarding", async () => {
      redisMock.get.mockResolvedValue(
        JSON.stringify(
          makeOnboardingState({ step: "email_verified" }),
        ) as never,
      );
      mockedUserRepo.emailExists.mockResolvedValue(false as never);
      mockedUserRepo.create.mockResolvedValue({
        id: "user-1",
        email: "guest@test.com",
        first_name: "Jane",
        last_name: "Doe",
        user_type: "guest",
        status: "active",
        is_email_verified: false,
        is_phone_verified: false,
        two_factor_enabled: false,
        login_with_pin_enabled: false,
        created_at: new Date(),
        updated_at: new Date(),
      } as never);
      mockedUserRepo.updateById.mockResolvedValue(undefined as never);
      (roleRepository.findBySlug as jest.Mock<(...a: any[]) => any>).mockResolvedValue({ id: "role-guest" });

      const tokens = await service.registerGuest(input);
      expect(tokens.accessToken).toBeDefined();
      expect(tokens.refreshToken).toBeDefined();
      expect(tokens.user.id).toBe("user-1");
      expect(redisMock.del).toHaveBeenCalledWith("onboarding:guest@test.com");
    });

    it.each([
      { name: "the onboarding session is missing", session: () => null },
      { name: "the email is not verified yet", session: () => JSON.stringify(makeOnboardingState({ step: "email_sent" })) },
    ])("rejects when $name", async ({ session }) => {
      redisMock.get.mockResolvedValue(session() as never);
      await expectAppError(service.registerGuest(input), 400, /verify your email/i);
    });

  });

  describe("login", () => {
    const input: LoginInput = {
      email: "guest@test.com",
      password: "Password1!",
    };

    it.each([
      { name: "an email OTP without 2FA", twoFactor: false, challenge: { emailOtpRequired: true, method: "email" } },
      { name: "a TOTP challenge with 2FA", twoFactor: true, challenge: { twoFactorRequired: true, method: "totp" } },
    ])("issues $name", async ({ twoFactor, challenge }) => {
      mockedUserRepo.findByEmail.mockResolvedValue(makeUser({ two_factor_enabled: twoFactor }) as never);
      await expect(service.login(input)).resolves.toMatchObject(challenge);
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
      redisMock.get.mockResolvedValue(null as never);
      await expectAppError(
        service.verifyLoginEmailOtp("guest@test.com", "123456"),
        400,
        /expired/i,
      );
    });

    it("rejects when OTP does not match", async () => {
      redisMock.get.mockResolvedValue(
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
      redisMock.get.mockResolvedValue(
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
      expect(redisMock.del).toHaveBeenCalledWith("login-otp:guest@test.com");
    });
  });

  describe("logout", () => {
    it("blocklists userId and deletes refresh token", async () => {
      await service.logout("user-1", "not.a.real.token", "refresh-token-abc");
      expect(redisMock.set).toHaveBeenCalledWith(
        "blocklist:user-1",
        "1",
        "EX",
        expect.any(Number),
      );
      expect(redisMock.del).toHaveBeenCalledWith("refresh:refresh-token-abc");
    });
  });
});
