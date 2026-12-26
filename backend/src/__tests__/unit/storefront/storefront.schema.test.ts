import { describe, it, expect } from "@jest/globals";
import {
  DEFAULT_STOREFRONT_CONFIG,
  contrastRatio,
  saveDraftSchema,
  storefrontConfigSchema,
} from "../../../domains/storefront/storefront.schema";

const withColors = (colors: Partial<{ primary: string; surface: string; text: string }>) => ({
  ...DEFAULT_STOREFRONT_CONFIG,
  tokens: {
    ...DEFAULT_STOREFRONT_CONFIG.tokens,
    colors: { ...DEFAULT_STOREFRONT_CONFIG.tokens.colors, ...colors },
  },
});

describe("contrastRatio", () => {
  it("is 21 for black on white and symmetric", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
  });

  it("is 1 for identical colours", () => {
    expect(contrastRatio("#17242f", "#17242f")).toBeCloseTo(1, 5);
  });
});

describe("storefrontConfigSchema", () => {
  it("accepts the default config", () => {
    const { error } = storefrontConfigSchema.validate(DEFAULT_STOREFRONT_CONFIG);
    expect(error).toBeUndefined();
  });

  it("lowercases hex colours", () => {
    const { value } = storefrontConfigSchema.validate(withColors({ primary: "#17242F" }));
    expect(value.tokens.colors.primary).toBe("#17242f");
  });

  it("rejects malformed colours", () => {
    const { error } = storefrontConfigSchema.validate(withColors({ primary: "red" }));
    expect(error).toBeDefined();
  });

  it("rejects low text contrast", () => {
    const { error } = storefrontConfigSchema.validate(withColors({ text: "#cccccc" }));
    expect(error?.message).toMatch(/at least 4.5/);
  });

  it("rejects primary that disappears into the background", () => {
    const { error } = storefrontConfigSchema.validate(withColors({ primary: "#f5f5f5" }));
    expect(error?.message).toMatch(/at least 3/);
  });

  it("rejects unknown fonts and extra copy length", () => {
    expect(
      storefrontConfigSchema.validate({
        ...DEFAULT_STOREFRONT_CONFIG,
        tokens: { ...DEFAULT_STOREFRONT_CONFIG.tokens, font: "comic-sans" },
      }).error,
    ).toBeDefined();
    expect(
      storefrontConfigSchema.validate({
        ...DEFAULT_STOREFRONT_CONFIG,
        headline: "x".repeat(81),
      }).error,
    ).toBeDefined();
  });

  it("allows null copy but not empty strings", () => {
    expect(storefrontConfigSchema.validate({ ...DEFAULT_STOREFRONT_CONFIG, headline: null }).error).toBeUndefined();
    expect(storefrontConfigSchema.validate({ ...DEFAULT_STOREFRONT_CONFIG, headline: "" }).error).toBeDefined();
  });
});

describe("saveDraftSchema", () => {
  it("requires expectedRev", () => {
    expect(saveDraftSchema.validate({ config: DEFAULT_STOREFRONT_CONFIG }).error).toBeDefined();
    expect(
      saveDraftSchema.validate({ config: DEFAULT_STOREFRONT_CONFIG, expectedRev: 0 }).error,
    ).toBeUndefined();
  });
});
