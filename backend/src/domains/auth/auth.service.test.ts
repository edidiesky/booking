/**
 * Unit tests for AuthService.
 */
import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import bcrypt from "bcryptjs";
<<<<<<< HEAD:backend/src/domains/auth/auth.service.test.ts
import redisClient from "../../config/redis";
=======
import redisClient from "../../../config/redis";
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7:backend/src/__tests__/unit/auth/auth.service.test.ts
import {
  AuthService,
  type LoginInput,
} from "./auth.service";
import {
  userRepository,
  type User,
<<<<<<< HEAD:backend/src/domains/auth/auth.service.test.ts
} from "./auth.repository";
import { roleRepository } from "../role/role.repository";
import type { UserStatus, UserType } from "../../types";
import { expectAppError } from "../../__tests__/helpers/expectAppError";
=======
} from "../../../domains/auth/auth.repository";
import type { UserStatus, UserType } from "../../../types";
import { expectAppError } from "../../helpers/expectAppError";
import { issueAuthCode, verifyAuthCode } from "../../../domains/auth/authCode";
import { tenantRepository } from "../../../domains/tenant/tenant.repository";
import { roleRepository } from "../../../domains/role/role.repository";
import { userRoleRepository } from "../../../domains/user-role/user-role.repository";
import { publishNotifyAuthOtp } from "../../../messaging/publisher";
import { sessionVersionRepository } from "../../../domains/auth/sessionVersion.repository";
jest.mock("../../../config/redis", () => ({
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
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7:backend/src/__tests__/unit/auth/auth.service.test.ts
jest.mock("bcryptjs");
jest.mock("jsonwebtoken", () => ({
  sign: jest.fn(() => "signed.access.token"),
  verify: jest.fn(),
  decode: jest.fn(() => null),
}));
jest.mock("nanoid", () => ({ nanoid: jest.fn(() => "nano-id-fixed") }));
jest.mock("uuid", () => ({ v4: jest.fn(() => "uuid-fixed") }));

<<<<<<< HEAD:backend/src/domains/auth/auth.service.test.ts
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
=======
jest.mock("../../../domains/auth/auth.repository", () => ({
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7:backend/src/__tests__/unit/auth/auth.service.test.ts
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

<<<<<<< HEAD:backend/src/domains/auth/auth.service.test.ts
jest.mock("../role/role.repository", () => ({
  roleRepository: { findBySlug: jest.fn() },
=======
jest.mock("../../../domains/role/role.repository", () => ({
  roleRepository: {
    findBySlug: jest.fn().mockResolvedValue({ id: "role-1" } as never),
  },
}));

jest.mock("../../../domains/session/session.repository", () => ({
  sessionRepository: {
    create: jest.fn().mockResolvedValue({ id: "session-1" } as never),
  },
}));

jest.mock("../../../domains/auth/idleTracking.repository", () => ({
  idleTrackingRepository: { start: jest.fn() },
}));

jest.mock("../../../domains/auth/sessionVersion.repository", () => ({
  sessionVersionRepository: {
    get: jest.fn().mockResolvedValue(0 as never),
    bump: jest.fn().mockResolvedValue(undefined as never),
  },
}));

jest.mock("../../../domains/auth/authCode", () => ({
  ...jest.requireActual<object>("../../../domains/auth/authCode"),
  issueAuthCode: jest.fn(),
  verifyAuthCode: jest.fn(),
}));

jest.mock("../../../domains/tenant/tenant.service", () => ({
  tenantService: {
    resolveAndClaimSubdomain: jest.fn().mockResolvedValue("acme" as never),
  },
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7:backend/src/__tests__/unit/auth/auth.service.test.ts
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

describe("AuthService – critical paths", () => {
  let service: AuthService;

  beforeEach(() => {
    {jest.clearAllMocks()};
    service = new AuthService();
    mockedBcrypt.hash.mockResolvedValue("$2b$12$hashed" as never);
    mockedBcrypt.compare.mockResolvedValue(true as never);
  });

<<<<<<< HEAD:backend/src/domains/auth/auth.service.test.ts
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

=======
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7:backend/src/__tests__/unit/auth/auth.service.test.ts
  describe("login", () => {
    const input: LoginInput = {
      email: "guest@test.com",
      password: "Password1!",
    };

<<<<<<< HEAD:backend/src/domains/auth/auth.service.test.ts
    it.each([
      { name: "an email OTP without 2FA", twoFactor: false, challenge: { emailOtpRequired: true, method: "email" } },
      { name: "a TOTP challenge with 2FA", twoFactor: true, challenge: { twoFactorRequired: true, method: "totp" } },
    ])("issues $name", async ({ twoFactor, challenge }) => {
      mockedUserRepo.findByEmail.mockResolvedValue(makeUser({ two_factor_enabled: twoFactor }) as never);
      await expect(service.login(input)).resolves.toMatchObject(challenge);
=======
    it("issues email OTP challenge without 2FA", async () => {
      mockedUserRepo.findByEmail.mockResolvedValue(makeUser() as never);
      const result = await service.login(input);
      expect(result).toMatchObject({
        emailOtpRequired: true,
        method: "email",
      });
>>>>>>> bb9dc0c59d9e4d621e3e34caf549c7a0bac6c2e7:backend/src/__tests__/unit/auth/auth.service.test.ts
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

  describe("requestCode", () => {
    it("publishes a code for any email", async () => {
      (issueAuthCode as jest.Mock).mockResolvedValue("654321" as never);
      await service.requestCode({ email: "A@Test.com", intent: "guest" });
      expect(issueAuthCode).toHaveBeenCalledWith("a@test.com");
      expect(publishNotifyAuthOtp).toHaveBeenCalledWith(
        expect.objectContaining({ email: "a@test.com", otp: "654321" }),
      );
    });

    it("resolves silently and sends nothing when throttled", async () => {
      (issueAuthCode as jest.Mock).mockResolvedValue(null as never);
      await expect(
        service.requestCode({ email: "a@test.com", intent: "host" }),
      ).resolves.toBeUndefined();
      expect(publishNotifyAuthOtp).not.toHaveBeenCalled();
    });
  });

  describe("verifyCode", () => {
    beforeEach(() => {
      (verifyAuthCode as jest.Mock).mockResolvedValue(undefined as never);
      mockedBcrypt.hash.mockResolvedValue("random-hash" as never);
    });

    it("propagates a bad code without touching users", async () => {
      (verifyAuthCode as jest.Mock).mockRejectedValue(
        new Error("bad") as never,
      );
      await expect(service.verifyCode("a@test.com", "000000")).rejects.toThrow(
        "bad",
      );
      expect(mockedUserRepo.findByEmail).not.toHaveBeenCalled();
    });

    it("creates a passwordless guest with profile and role for a new email", async () => {
      mockedUserRepo.findByEmail.mockResolvedValue(null as never);
      mockedUserRepo.create.mockResolvedValue({ id: "new-1" } as never);
      mockedUserRepo.updateById.mockResolvedValue(undefined as never);
      mockedUserRepo.findByIdWithSecrets.mockResolvedValue(
        makeUser({ id: "new-1", first_name: undefined, last_name: undefined }) as never,
      );

      const result = await service.verifyCode("new@test.com", "123456");

      expect(mockedUserRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "new@test.com",
          passwordHash: "random-hash",
          userType: "guest",
        }),
        expect.anything(),
      );
      expect(mockedUserRepo.updateById).toHaveBeenCalledWith(
        "new-1",
        expect.objectContaining({ status: "active", is_email_verified: true }),
        expect.anything(),
      );
      expect(roleRepository.findBySlug).toHaveBeenCalledWith("guest");
      expect(userRoleRepository.assign).toHaveBeenCalledWith(
        expect.objectContaining({ userId: "new-1", tenantId: null }),
        expect.anything(),
      );
      expect("accessToken" in result).toBe(true);
    });

    it("signs in an existing user and marks the email verified", async () => {
      mockedUserRepo.findByEmail.mockResolvedValue(
        makeUser({ is_email_verified: false }) as never,
      );
      mockedUserRepo.updateById.mockResolvedValue(undefined as never);
      const result = await service.verifyCode("guest@test.com", "123456");
      expect(mockedUserRepo.create).not.toHaveBeenCalled();
      expect(mockedUserRepo.updateById).toHaveBeenCalledWith("user-1", {
        is_email_verified: true,
      });
      expect("accessToken" in result).toBe(true);
    });

    it("blocks suspended accounts", async () => {
      mockedUserRepo.findByEmail.mockResolvedValue(
        makeUser({ status: "suspended" as UserStatus }) as never,
      );
      await expectAppError(
        service.verifyCode("guest@test.com", "123456"),
        403,
        /suspended/i,
      );
    });

    it("returns a 2FA challenge instead of tokens when 2FA is on", async () => {
      mockedUserRepo.findByEmail.mockResolvedValue(
        makeUser({ two_factor_enabled: true }) as never,
      );
      const result = await service.verifyCode("guest@test.com", "123456");
      expect(result).toMatchObject({
        twoFactorRequired: true,
        method: "totp",
      });
      expect("accessToken" in result).toBe(false);
    });
  });

  describe("becomeHost", () => {
    const input = { tenantName: "Acme Stays", tenantSlug: "acme-stays" };
    const mockedTenantRepo = tenantRepository as jest.Mocked<
      typeof tenantRepository
    >;

    beforeEach(() => {
      mockedUserRepo.findById.mockResolvedValue(makeUser() as never);
      mockedTenantRepo.slugExists.mockResolvedValue(false as never);
      mockedTenantRepo.findBySubdomain.mockResolvedValue(null as never);
      mockedTenantRepo.create.mockResolvedValue({ id: "tenant-1" } as never);
      mockedUserRepo.promoteGuestToHost.mockResolvedValue(makeUser() as never);
      mockedUserRepo.updateById.mockResolvedValue(undefined as never);
    });

    it("rejects accounts that are not guests", async () => {
      mockedUserRepo.findById.mockResolvedValue(
        makeUser({ user_type: "host:admin" as UserType }) as never,
      );
      await expectAppError(service.becomeHost("user-1", input), 409);
      expect(mockedTenantRepo.create).not.toHaveBeenCalled();
    });

    it("rejects a slug that is taken as slug or subdomain", async () => {
      mockedTenantRepo.findBySubdomain.mockResolvedValue({ id: "x" } as never);
      await expectAppError(
        service.becomeHost("user-1", input),
        409,
        /already taken/i,
      );
    });

    it("rejects when a concurrent request already promoted the user", async () => {
      mockedUserRepo.promoteGuestToHost.mockResolvedValue(null as never);
      await expectAppError(service.becomeHost("user-1", input), 409);
      expect(mockedTenantRepo.create).not.toHaveBeenCalled();
    });

    it("creates the tenant without a client supplied fee and reissues host tokens", async () => {
      const tokens = await service.becomeHost("user-1", input);

      const createArg = mockedTenantRepo.create.mock.calls[0][0] as Record<
        string,
        unknown
      >;
      expect(createArg).toEqual({
        slug: "acme-stays",
        name: "Acme Stays",
        ownerUserId: "user-1",
      });
      expect(userRoleRepository.assign).toHaveBeenCalledWith(
        expect.objectContaining({ userId: "user-1", tenantId: "tenant-1" }),
        expect.anything(),
      );
      expect(sessionVersionRepository.bump).toHaveBeenCalledWith("user-1");
      expect(tokens.user).toMatchObject({
        userType: "host:admin",
        tenantId: "tenant-1",
      });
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
