import Joi from "joi";

export const FONT_KEYS = ["instrument", "dm-sans", "system"] as const;
export const RADIUS_KEYS = ["none", "sm", "md", "full"] as const;

export interface StorefrontConfig {
  schemaVersion: 1;
  tokens: {
    colors: { primary: string; surface: string; text: string };
    font: (typeof FONT_KEYS)[number];
    radius: (typeof RADIUS_KEYS)[number];
  };
  headline: string | null;
  subline: string | null;
}

export const DEFAULT_STOREFRONT_CONFIG: StorefrontConfig = {
  schemaVersion: 1,
  tokens: {
    colors: { primary: "#17242f", surface: "#ffffff", text: "#0a0a0a" },
    font: "instrument",
    radius: "md",
  },
  headline: null,
  subline: null,
};

const channel = (c: number): number => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((n >> 16) & 255) +
    0.7152 * channel((n >> 8) & 255) +
    0.0722 * channel(n & 255)
  );
};

/** WCAG 2.x contrast ratio between two #rrggbb colours. */
export const contrastRatio = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const hex = Joi.string()
  .pattern(/^#[0-9a-fA-F]{6}$/)
  .lowercase()
  .required();

export const storefrontConfigSchema = Joi.object<StorefrontConfig>({
  schemaVersion: Joi.number().valid(1).required(),
  tokens: Joi.object({
    colors: Joi.object({ primary: hex, surface: hex, text: hex }).required(),
    font: Joi.string()
      .valid(...FONT_KEYS)
      .required(),
    radius: Joi.string()
      .valid(...RADIUS_KEYS)
      .required(),
  }).required(),
  headline: Joi.string().trim().min(1).max(80).allow(null).required(),
  subline: Joi.string().trim().min(1).max(200).allow(null).required(),
})
  .custom((config: StorefrontConfig, helpers) => {
    const { primary, surface, text } = config.tokens.colors;
    if (contrastRatio(text, surface) < 4.5) {
      return helpers.error("storefront.textContrast");
    }
    if (contrastRatio(primary, surface) < 3) {
      return helpers.error("storefront.primaryContrast");
    }
    return config;
  })
  .messages({
    "storefront.textContrast":
      "Text colour needs a contrast ratio of at least 4.5 against the background.",
    "storefront.primaryContrast":
      "Primary colour needs a contrast ratio of at least 3 against the background.",
  });

export const saveDraftSchema = Joi.object({
  expectedRev: Joi.number().integer().min(0).required(),
  config: storefrontConfigSchema.required(),
});

export const publishSchema = Joi.object({
  expectedRev: Joi.number().integer().min(1).required(),
});

export const rollbackSchema = Joi.object({
  version: Joi.number().integer().min(1).required(),
});

export const hostQuerySchema = Joi.object({
  host: Joi.string()
    .max(260)
    .pattern(/^[a-z0-9.-]+(:\d{1,5})?$/i)
    .required(),
});
