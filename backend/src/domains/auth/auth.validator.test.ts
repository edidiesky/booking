import { describe, it, expect } from "@jest/globals";
import {
  requestCodeSchema,
  verifyCodeSchema,
  becomeHostSchema,
} from "../../../domains/auth/auth.validator";

const options = { abortEarly: false, stripUnknown: true } as const;

describe("auth validators", () => {
  it("requires a valid intent when requesting a code", () => {
    expect(
      requestCodeSchema.validate({ email: "a@test.com", intent: "admin" }, options)
        .error,
    ).toBeDefined();
    expect(
      requestCodeSchema.validate({ email: "A@Test.com", intent: "host" }, options)
        .value,
    ).toEqual({ email: "a@test.com", intent: "host" });
  });

  it("accepts only 6 digit codes", () => {
    for (const code of ["12345", "1234567", "12a456", " 12345"]) {
      expect(
        verifyCodeSchema.validate({ email: "a@test.com", code }, options).error,
      ).toBeDefined();
    }
    expect(
      verifyCodeSchema.validate({ email: "a@test.com", code: "123456" }, options)
        .error,
    ).toBeUndefined();
  });

  it("validates the workspace slug and ignores extra fields", () => {
    const bad = becomeHostSchema.validate(
      { tenantName: "Acme", tenantSlug: "-Bad Slug-" },
      options,
    );
    expect(bad.error).toBeDefined();
    const good = becomeHostSchema.validate(
      { tenantName: "Acme", tenantSlug: "Acme-Stays", platformFeePct: 0 },
      options,
    );
    expect(good.value).toEqual({ tenantName: "Acme", tenantSlug: "acme-stays" });
  });
});
