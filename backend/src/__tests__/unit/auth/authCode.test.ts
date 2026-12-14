import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { expectAppError } from "../../helpers/expectAppError";

const store = new Map<string, string>();
jest.mock("../../../config/redis", () => ({
  __esModule: true,
  default: {
    get: jest.fn(async (k: string) => store.get(k) ?? null),
    set: jest.fn(async (k: string, v: string, ...rest: unknown[]) => {
      if (rest.includes("NX") && store.has(k)) return null;
      store.set(k, v);
      return "OK";
    }),
    del: jest.fn(async (...keys: string[]) =>
      keys.reduce((n, k) => n + (store.delete(k) ? 1 : 0), 0),
    ),
    incr: jest.fn(async (k: string) => {
      const next = Number(store.get(k) ?? 0) + 1;
      store.set(k, String(next));
      return next;
    }),
    expire: jest.fn(async () => 1),
  },
}));

process.env.JWT_SECRET = "test-jwt-secret";

import {
  issueAuthCode,
  verifyAuthCode,
  generateCode,
  MAX_ATTEMPTS,
  MAX_CODES_PER_HOUR,
} from "../../../domains/auth/authCode";

const EMAIL = "guest@test.com";

/** Clears only the resend cooldown so the hourly cap can be exercised. */
const clearCooldown = () => {
  for (const key of [...store.keys()]) {
    if (key.startsWith("auth-code-cooldown:")) store.delete(key);
  }
};

describe("authCode", () => {
  beforeEach(() => store.clear());

  it("generates 6 digit numeric codes", () => {
    for (let i = 0; i < 200; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });

  it("never stores the code in plain text", async () => {
    const code = (await issueAuthCode(EMAIL))!;
    expect([...store.values()].some((v) => v.includes(code))).toBe(false);
  });

  it("accepts the right code once and rejects replay", async () => {
    const code = (await issueAuthCode(EMAIL))!;
    await expect(verifyAuthCode(EMAIL, code)).resolves.toBeUndefined();
    await expectAppError(verifyAuthCode(EMAIL, code), 410);
  });

  it("reports remaining attempts on a wrong code", async () => {
    await issueAuthCode(EMAIL);
    await expectAppError(
      verifyAuthCode(EMAIL, "000000"),
      400,
      new RegExp(`${MAX_ATTEMPTS - 1} attempts left`),
    );
  });

  it("locks the code after the attempt cap, even for the right code", async () => {
    const code = (await issueAuthCode(EMAIL))!;
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < MAX_ATTEMPTS - 1; i++) {
      await expectAppError(verifyAuthCode(EMAIL, wrong), 400);
    }
    await expectAppError(verifyAuthCode(EMAIL, wrong), 410, /Too many attempts/);
    await expectAppError(verifyAuthCode(EMAIL, code), 410);
  });

  it("returns 410 when no code was issued", async () => {
    await expectAppError(verifyAuthCode(EMAIL, "123456"), 410, /expired/i);
  });

  it("only lets one of two concurrent correct submissions win", async () => {
    const code = (await issueAuthCode(EMAIL))!;
    const results = await Promise.allSettled([
      verifyAuthCode(EMAIL, code),
      verifyAuthCode(EMAIL, code),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("applies a resend cooldown without overwriting the live code", async () => {
    const first = (await issueAuthCode(EMAIL))!;
    expect(await issueAuthCode(EMAIL)).toBeNull();
    await expect(verifyAuthCode(EMAIL, first)).resolves.toBeUndefined();
  });

  it("caps codes per hour", async () => {
    for (let i = 0; i < MAX_CODES_PER_HOUR; i++) {
      expect(await issueAuthCode(EMAIL)).not.toBeNull();
      clearCooldown();
    }
    expect(await issueAuthCode(EMAIL)).toBeNull();
  });

  it("keeps state per email", async () => {
    const code = (await issueAuthCode(EMAIL))!;
    await expectAppError(verifyAuthCode("other@test.com", code), 410);
  });
});
