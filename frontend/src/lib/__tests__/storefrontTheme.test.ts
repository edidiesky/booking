import { describe, it, expect } from "vitest";
import {
  DEFAULT_STOREFRONT_CONFIG,
  PRESETS,
  contrastRatio,
  isHex,
  mix,
  mutedColor,
  onColor,
  themeVars,
  validateTheme,
} from "../storefrontTheme";

describe("contrastRatio (must match the API)", () => {
  it("is 21 for black on white, symmetric, and 1 for identical", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrastRatio("#17242f", "#17242f")).toBeCloseTo(1, 5);
  });
});

describe("presets", () => {
  it.each(PRESETS.map((p) => [p.name, p] as const))("%s passes the server's rules", (_n, p) => {
    expect(validateTheme(p.tokens)).toBeNull();
  });

  it("the default config passes", () => {
    expect(validateTheme(DEFAULT_STOREFRONT_CONFIG.tokens)).toBeNull();
  });
});

describe("validateTheme", () => {
  const tokens = DEFAULT_STOREFRONT_CONFIG.tokens;
  it("rejects incomplete hex", () => {
    expect(validateTheme({ ...tokens, colors: { ...tokens.colors, primary: "#17" } })).toMatch(/full hex/);
  });
  it("rejects low text contrast", () => {
    expect(validateTheme({ ...tokens, colors: { ...tokens.colors, text: "#cccccc" } })).toMatch(/4.5/);
  });
  it("rejects a primary that vanishes into the background", () => {
    expect(validateTheme({ ...tokens, colors: { ...tokens.colors, primary: "#f5f5f5" } })).toMatch(/at least 3/);
  });
});

describe("derived colours", () => {
  it("onColor always gives at least AA for text on the primary", () => {
    for (let i = 0; i < 4096; i += 7) {
      const hex = `#${((i * 4099) & 0xffffff).toString(16).padStart(6, "0")}`;
      expect(contrastRatio(hex, onColor(hex))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("mutedColor never drops below AA, for every preset", () => {
    for (const { tokens } of PRESETS) {
      const { text, surface } = tokens.colors;
      expect(contrastRatio(mutedColor(text, surface), surface)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("mix interpolates in sRGB", () => {
    expect(mix("#ffffff", "#000000", 0.5)).toBe("#808080");
    expect(mix("#ff0000", "#0000ff", 1)).toBe("#ff0000");
  });
});

describe("themeVars", () => {
  it("emits every token the stylesheet and Tailwind read", () => {
    const vars = themeVars(PRESETS[1]!.tokens) as Record<string, string>;
    expect(vars["--sf-primary"]).toBe("#e4ff8f");
    expect(vars["--sf-on-primary"]).toBe("#000000");
    expect(vars["--sf-surface"]).toBe("#17242f");
    expect(vars["--sf-radius"]).toBe("4px");
    expect(Object.keys(vars).sort()).toEqual(
      ["--sf-border", "--sf-font", "--sf-muted", "--sf-on-primary", "--sf-primary", "--sf-radius", "--sf-subtle", "--sf-surface", "--sf-text"],
    );
  });
});

describe("isHex", () => {
  it("accepts only #rrggbb", () => {
    expect(isHex("#a1B2c3")).toBe(true);
    expect(isHex("a1b2c3")).toBe(false);
    expect(isHex("#abc")).toBe(false);
  });
});
