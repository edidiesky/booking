/**
 * Unit tests for OnboardingService.
 */
import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import bcrypt from "bcryptjs";
import { OnboardingService } from "./onboarding.service";
import {
  userRepository,
  type User,
} from "./auth.repository";
import type { UserStatus, UserType } from "../../types";
import { expectAppError } from "../../__tests__/helpers/expectAppError";
import { profileRepository } from "../profile/profile.repository";
import { issueAuthCode, verifyAuthCode } from "./authCode";
import { tenantRepository } from "../tenant/tenant.repository";
import { roleRepository } from "../role/role.repository";
import { userRoleRepository } from "../user-role/user-role.repository";
import { publishNotifyAuthOtp } from "../../messaging/publisher";
import { sessionVersionRepository } from "./sessionVersion.repository";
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
    update: jest.fn().mockResolvedValue(undefined as never),
  },
}));

jest.mock("../tenant/tenant.repository", () => ({
  tenantRepository: {
    findById: jest.fn(),
    create: jest.fn(),
    slugExists: jest.fn(),
    findBySubdomain: jest.fn(),
    setSessionTenant: jest.fn(),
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

describe("OnboardingService", () => {
  let service: OnboardingService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new OnboardingService();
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

  describe("completeProfile", () => {
    it("splits the name and saves the job title", async () => {
      mockedUserRepo.updateById.mockResolvedValue(makeUser() as never);
      await expect(
        service.completeProfile("user-1", { name: "Ada Obi", jobTitle: "Founder" }),
      ).resolves.toMatchObject({ firstName: "Ada", lastName: "Obi", onboarded: true });
      expect(profileRepository.update).toHaveBeenCalledWith("user-1", {
        display_name: "Ada Obi",
        job_title: "Founder",
      });
    });
  });
});
