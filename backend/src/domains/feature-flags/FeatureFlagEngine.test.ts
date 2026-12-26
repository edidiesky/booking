import { describe, it, expect } from "@jest/globals";
import { FeatureFlagEngine } from "./FeatureFlagEngine";
import { ALL_FEATURE_FLAG_KEYS, FEATURE_FLAG_DEFAULT } from "../../config/feature-registry";

const key = ALL_FEATURE_FLAG_KEYS[0]!;
const stored = Object.fromEntries(ALL_FEATURE_FLAG_KEYS.map((k) => [k, !FEATURE_FLAG_DEFAULT]));
const engine = () => new FeatureFlagEngine({ getAll: async () => stored } as never);

describe("FeatureFlagEngine", () => {
  it("answers with the default before it has started", () => {
    expect(engine().isEnabled(key)).toBe(FEATURE_FLAG_DEFAULT);
  });

  it("serves stored values after start, then applies live updates", async () => {
    const flags = engine();
    await flags.start();
    expect(flags.isEnabled(key)).toBe(!FEATURE_FLAG_DEFAULT);

    flags.applyUpdate(key, FEATURE_FLAG_DEFAULT);

    expect(flags.isEnabled(key)).toBe(FEATURE_FLAG_DEFAULT);
  });
});
