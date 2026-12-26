export const FEATURE_FLAGS = {
  SELLER_MESSAGING: "feature.seller-messaging",
  SELLER_CUSTOM_DOMAIN: "feature.seller-custom-domain",
  NEW_CHECKOUT_FLOW: "feature.new-checkout-flow",
  SELLER_STOREFRONT_MAP_VIEW: "feature.storefront-map-view",
  AUTH_FLOW_V2: "feature.auth-flow-v2",
} as const;

export type FeatureFlagKey = (typeof FEATURE_FLAGS)[keyof typeof FEATURE_FLAGS];

export const ALL_FEATURE_FLAG_KEYS: FeatureFlagKey[] =
  Object.values(FEATURE_FLAGS);

export function isKnownFeatureFlag(key: string): key is FeatureFlagKey {
  return (ALL_FEATURE_FLAG_KEYS as string[]).includes(key);
}

/** Default when Redis has no key yet. Prefer false for risky flags in prod if you tighten later. */
export const FEATURE_FLAG_DEFAULT = true;

/** Flags that must start off until someone turns them on. */
const FEATURE_FLAG_DEFAULT_OVERRIDES: Partial<Record<FeatureFlagKey, boolean>> = {
  [FEATURE_FLAGS.AUTH_FLOW_V2]: false,
};

export const defaultFor = (key: FeatureFlagKey): boolean =>
  FEATURE_FLAG_DEFAULT_OVERRIDES[key] ?? FEATURE_FLAG_DEFAULT;

/** Safe to expose without authentication. The values are not secrets. */
export const PUBLIC_FEATURE_FLAGS: FeatureFlagKey[] = [FEATURE_FLAGS.AUTH_FLOW_V2];