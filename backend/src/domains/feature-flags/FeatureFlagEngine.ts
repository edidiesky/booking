import {
  ALL_FEATURE_FLAG_KEYS,
  FEATURE_FLAG_DEFAULT,
  type FeatureFlagKey,
} from "../../config/feature-registry";
import type { FeatureFlagRepository } from "./featureFlag.repository";

export class FeatureFlagEngine {
  private cache = new Map<FeatureFlagKey, boolean>();
  private ready = false;

  constructor(private readonly repository: FeatureFlagRepository) {}

  /**
   * @description Start feature flag
   * @returns {Promise<void>} Nothing
   */
  async start(): Promise<void> {
    const current = await this.repository.getAll();
    for (const key of ALL_FEATURE_FLAG_KEYS) {
      this.cache.set(key, current[key]);
    }
    this.ready = true;
  }

  /**
   * @description Apply update
   * @param {FeatureFlagKey} key - Key
   * @param {boolean} enabled - Enabled
   * @returns {void} Nothing
   */
  applyUpdate(key: FeatureFlagKey, enabled: boolean): void {
    this.cache.set(key, enabled);
  }

  /**
   * @description Is enabled
   * @param {FeatureFlagKey} key - Key
   * @returns {boolean} The result of is enabled
   */
  isEnabled(key: FeatureFlagKey): boolean {
    if (!this.ready) return FEATURE_FLAG_DEFAULT;
    return this.cache.get(key) ?? FEATURE_FLAG_DEFAULT;
  }

  /**
   * @description Get all
   * @returns {Record<FeatureFlagKey, boolean>} The result of get all
   */
  getAll(): Record<FeatureFlagKey, boolean> {
    const result = {} as Record<FeatureFlagKey, boolean>;
    for (const key of ALL_FEATURE_FLAG_KEYS) {
      result[key] = this.cache.get(key) ?? FEATURE_FLAG_DEFAULT;
    }
    return result;
  }
}

let engineRef: FeatureFlagEngine | null = null;

export function setFeatureFlagEngine(engine: FeatureFlagEngine): void {
  engineRef = engine;
}

export function getFeatureFlagEngine(): FeatureFlagEngine {
  if (!engineRef) {
    throw new Error("FeatureFlagEngine not initialized");
  }
  return engineRef;
}

export function isFeatureEnabled(key: FeatureFlagKey): boolean {
  return getFeatureFlagEngine().isEnabled(key);
}