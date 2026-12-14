import { describe, it, expect } from "@jest/globals";
import { defaultFor, FEATURE_FLAGS, PUBLIC_FEATURE_FLAGS } from "../../config/feature-registry";

describe("auth flow flag", () => {
  it("starts off until someone enables it", () => {
    expect(defaultFor(FEATURE_FLAGS.AUTH_FLOW_V2)).toBe(false);
  });

  it("keeps the old default for existing flags", () => {
    expect(defaultFor(FEATURE_FLAGS.SELLER_MESSAGING)).toBe(true);
  });

  it("is the only flag exposed without authentication", () => {
    expect(PUBLIC_FEATURE_FLAGS).toEqual([FEATURE_FLAGS.AUTH_FLOW_V2]);
  });
});
