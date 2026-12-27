import type { Redis } from "ioredis";
import logger from "../../utils/logger";
import {
  ALL_FEATURE_FLAG_KEYS,
  defaultFor,
  type FeatureFlagKey,
} from "../../config/feature-registry";

const KEY_PREFIX = "featureflag:";
export const FEATURE_FLAG_CHANNEL = "featureflag:updates";

export interface FeatureFlagUpdateMessage {
  key: FeatureFlagKey;
  enabled: boolean;
  changedBy: string;
  changedAt: string;
}

export class FeatureFlagRepository {
  constructor(private readonly redis: Redis) {}

  /**
   * @description Parse feature flag
   * @param {string | null} raw - Raw
   * @param {FeatureFlagKey} key - Flag key
   * @returns {boolean} The query result
   */
  private parse(raw: string | null, key: FeatureFlagKey): boolean {
    if (raw === null) return defaultFor(key);
    return raw === "true";
  }

  /**
   * @description Get all
   * @returns {Promise<Record<FeatureFlagKey, boolean>>} The query result
   */
  async getAll(): Promise<Record<FeatureFlagKey, boolean>> {
    const result = {} as Record<FeatureFlagKey, boolean>;
    for (const key of ALL_FEATURE_FLAG_KEYS) {
      const raw = await this.redis.get(KEY_PREFIX + key);
      result[key] = this.parse(raw, key);
    }
    return result;
  }

  /**
   * @description Get feature flag
   * @param {FeatureFlagKey} key - Key
   * @returns {Promise<boolean>} The query result
   */
  async get(key: FeatureFlagKey): Promise<boolean> {
    return this.parse(await this.redis.get(KEY_PREFIX + key), key);
  }

  /**
   * @description Set feature flag
   * @param {FeatureFlagKey} key - Key
   * @param {boolean} enabled - Enabled
   * @param {string} changedBy - Changed by
   * @returns {Promise<void>} Nothing
   */
  async set(
    key: FeatureFlagKey,
    enabled: boolean,
    changedBy: string,
  ): Promise<void> {
    await this.redis.set(KEY_PREFIX + key, String(enabled));

    const message: FeatureFlagUpdateMessage = {
      key,
      enabled,
      changedBy,
      changedAt: new Date().toISOString(),
    };

    await this.redis.publish(FEATURE_FLAG_CHANNEL, JSON.stringify(message));

    logger.info("feature_flag_changed", {
      event: "feature_flag_changed",
      key,
      enabled,
      changedBy,
    });
  }
}