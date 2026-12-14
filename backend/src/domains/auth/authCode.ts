import crypto from "crypto";
import redisClient from "../../config/redis";
import { AppError } from "../../utils/AppError";

export const CODE_TTL_SEC = 10 * 60;
export const MAX_ATTEMPTS = 5;
export const RESEND_COOLDOWN_SEC = 30;
export const MAX_CODES_PER_HOUR = 5;


const sha256 = (value: string) =>
  crypto.createHash("sha256").update(value).digest("hex");

const keysFor = (email: string) => {
  const id = sha256(email);
  return {
    code: `auth-code:${id}`,
    attempts: `auth-code-attempts:${id}`,
    cooldown: `auth-code-cooldown:${id}`,
    hourly: `auth-code-hourly:${id}`,
  };
};

export const generateCode = (): string =>
  String(crypto.randomInt(100_000, 1_000_000));

const digest = (email: string, code: string): Buffer =>
  crypto
    .createHmac("sha256", process.env.JWT_SECRET!)
    .update(`auth-code:${email}:${code}`)
    .digest();

/**
 * Stores a fresh code for the email and returns it, or null when the request
 * is throttled. The caller treats both outcomes identically so a response
 * never reveals whether a code was sent.
 */
export async function issueAuthCode(email: string): Promise<string | null> {
  const keys = keysFor(email);

  const cooled = await redisClient.set(
    keys.cooldown,
    "1",
    "EX",
    RESEND_COOLDOWN_SEC,
    "NX",
  );
  if (cooled !== "OK") return null;

  const sentThisHour = await redisClient.incr(keys.hourly);
  if (sentThisHour === 1) await redisClient.expire(keys.hourly, 60 * 60);
  if (sentThisHour > MAX_CODES_PER_HOUR) return null;

  const code = generateCode();
  await redisClient.set(
    keys.code,
    digest(email, code).toString("hex"),
    "EX",
    CODE_TTL_SEC,
  );
  await redisClient.del(keys.attempts);
  return code;
}

const expired = () =>
  new AppError(
    "This code has expired or was used. Request a new one.",
    410,
    "CODE_EXPIRED",
  );

/** Throws unless the code is correct. A correct code can be used once. */
export async function verifyAuthCode(
  email: string,
  code: string,
): Promise<void> {
  const keys = keysFor(email);

  const attempts = await redisClient.incr(keys.attempts);
  if (attempts === 1) await redisClient.expire(keys.attempts, CODE_TTL_SEC);
  if (attempts > MAX_ATTEMPTS) {
    await redisClient.del(keys.code);
    throw new AppError(
      "Too many attempts. Request a new code.",
      410,
      "CODE_LOCKED",
    );
  }

  const stored = await redisClient.get(keys.code);
  if (!stored) throw expired();

  const expectedHash = Buffer.from(stored, "hex");
  const givenHash = digest(email, code);
  if (!crypto.timingSafeEqual(expectedHash, givenHash)) {
    const left = MAX_ATTEMPTS - attempts;
    if (left <= 0) {
      await redisClient.del(keys.code);
      throw new AppError(
        "Too many attempts. Request a new code.",
        410,
        "CODE_LOCKED",
      );
    }
    throw AppError.badRequest(
      `Code is incorrect. ${left} ${left === 1 ? "attempt" : "attempts"} left.`,
      undefined,
      "CODE_INCORRECT",
    );
  }

  // DEL returns 1 for exactly one of any concurrent correct submissions.
  if ((await redisClient.del(keys.code)) !== 1) throw expired();
  await redisClient.del(keys.attempts);
}

/**
 * Attempt cap for legacy single-key codes (onboarding token, login OTP).
 * Returns the attempts used so far, including this one.
 */
export async function countAttempt(
  scope: string,
  subject: string,
  ttlSec: number,
): Promise<number> {
  const key = `${scope}-attempts:${sha256(subject)}`;
  const used = await redisClient.incr(key);
  if (used === 1) await redisClient.expire(key, ttlSec);
  return used;
}

export const clearAttempts = (scope: string, subject: string) =>
  redisClient.del(`${scope}-attempts:${sha256(subject)}`);

export const safeEqualText = (a: string, b: string): boolean => {
  const left = crypto.createHash("sha256").update(a).digest();
  const right = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(left, right);
};
