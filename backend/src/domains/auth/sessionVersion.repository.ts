import type { Redis } from "ioredis";
import redisClient from "../../config/redis";

const KEY_PREFIX = "session-version:";

export class SessionVersionRepository {
  constructor(private readonly redis: Redis) {}

  /**
   * @description Get session version
   * @param {string} userId - User id
   * @returns {Promise<number>} The query result
   */
  async get(userId: string): Promise<number> {
    const raw = await this.redis.get(KEY_PREFIX + userId);
    return raw ? parseInt(raw, 10) : 0;
  }

  /**
   * @description Bump session version
   * @param {string} userId - User id
   * @returns {Promise<void>} Nothing
   */
  async bump(userId: string): Promise<void> {
    await this.redis.incr(KEY_PREFIX + userId);
  }
}

export const sessionVersionRepository = new SessionVersionRepository(redisClient);
