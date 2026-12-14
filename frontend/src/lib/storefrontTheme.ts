import type { CSSProperties } from "react";

export const FONT_OPTIONS = [
  { key: "instrument", label: "Instrument Sans", stack: '"Instrument Sans", system-ui, sans-serif' },
  { key: "dm-sans", label: "DM Sans", stack: '"DM Sans", system-ui, sans-serif' },
  { key: "system", label: "System", stack: "system-ui, sans-serif" },
] as const;

export const RADIUS_OPTIONS = [
  { key: "none", label: "Square", px: "0px" },
  { key: "sm", label: "Subtle", px: "4px" },
  { key: "md", label: "Rounded", px: "8px" },
  { key: "full", label: "Pill", px: "9999px" },
] as const;

export type FontKey = (typeof FONT_OPTIONS)[number]["key"];
export type RadiusKey = (typeof RADIUS_OPTIONS)[number]["key"];

export interface StorefrontTokens {
  colors: { primary: string; surface: string; text: string };
  font: FontKey;
  radius: RadiusKey;
}

export interface StorefrontConfig {
  schemaVersion: 1;
  tokens: StorefrontTokens;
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

export const PRESETS: { name: string; tokens: StorefrontTokens }[] = [
  {
    name: "Midnight",
    tokens: { colors: { primary: "#17242f", surface: "#ffffff", text: "#0a0a0a" }, font: "instrument", radius: "none" },
  },
  {
    name: "Citrus",
    tokens: { colors: { primary: "#e4ff8f", surface: "#17242f", text: "#f5f5f0" }, font: "instrument", radius: "sm" },
  },
  {
    name: "Ocean",
    tokens: { colors: { primary: "#0d7377", surface: "#f4f9f9", text: "#10282a" }, font: "dm-sans", radius: "md" },
  },
  {
    name: "Sand",
    tokens: { colors: { primary: "#8a4b2a", surface: "#faf6f0", text: "#2a1d14" }, font: "dm-sans", radius: "md" },
  },
  {
    name: "Berry",
    tokens: { colors: { primary: "#6d28d9", surface: "#ffffff", text: "#1a1033" }, font: "system", radius: "full" },
  },
];

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (v: string) => HEX.test(v);

const channel = (c: number) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

/** Same formula as the API, so the editor never offers what the server rejects. */
export const contrastRatio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

export const onColor = (bg: string) =>
  contrastRatio(bg, "#ffffff") >= contrastRatio(bg, "#000000") ? "#ffffff" : "#000000";

/** Mix `a` into `b` by `t` (0 = all b, 1 = all a). */
export const mix = (a: string, b: string, t: number) => {
  const [ar, ag, ab] = rgb(a);
  const [br, bg, bb] = rgb(b);
  const to = (x: number, y: number) =>
    Math.round(x * t + y * (1 - t)).toString(16).padStart(2, "0");
  return `#${to(ar, br)}${to(ag, bg)}${to(ab, bb)}`;
};

/** Secondary text: a softened text colour, but never below AA on the surface. */
export const mutedColor = (text: string, surface: string) => {
  const softened = mix(text, surface, 0.7);
  return contrastRatio(softened, surface) >= 4.5 ? softened : text;
};

export const validateTheme = ({ colors }: StorefrontTokens): string | null => {
  if (!isHex(colors.primary) || !isHex(colors.surface) || !isHex(colors.text)) {
    return "Use full hex colours like #17242f.";
  }
  if (contrastRatio(colors.text, colors.surface) < 4.5) {
    return "Text colour needs a contrast ratio of at least 4.5 against the background.";
  }
  if (contrastRatio(colors.primary, colors.surface) < 3) {
    return "Primary colour needs a contrast ratio of at least 3 against the background.";
  }
  return null;
};

export const themeVars = ({ colors, font, radius }: StorefrontTokens): CSSProperties =>
  ({
    "--sf-primary": colors.primary,
    "--sf-on-primary": onColor(colors.primary),
    "--sf-surface": colors.surface,
    "--sf-text": colors.text,
    "--sf-muted": mutedColor(colors.text, colors.surface),
    "--sf-border": mix(colors.text, colors.surface, 0.15),
    "--sf-subtle": mix(colors.text, colors.surface, 0.06),
    "--sf-radius": RADIUS_OPTIONS.find((r) => r.key === radius)!.px,
    "--sf-font": FONT_OPTIONS.find((f) => f.key === font)!.stack,
  }) as CSSProperties;
