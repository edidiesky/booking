import { describe, it, expect } from "@jest/globals";
import { AuthValidator } from "./auth.validator";

const options = { abortEarly: false, stripUnknown: true } as const;

describe("auth validators", () => {
  it("requires a valid intent when requesting a code", () => {
    expect(
      AuthValidator.requestCode.validate({ email: "a@test.com", intent: "admin" }, options)
        .error,
    ).toBeDefined();
    expect(
      AuthValidator.requestCode.validate({ email: "A@Test.com", intent: "host" }, options)
        .value,
    ).toEqual({ email: "a@test.com", intent: "host" });
  });

  it("accepts only 6 digit codes", () => {
    for (const code of ["12345", "1234567", "12a456", " 12345"]) {
      expect(
        AuthValidator.verifyCode.validate({ email: "a@test.com", code }, options).error,
      ).toBeDefined();
    }
    expect(
      AuthValidator.verifyCode.validate({ email: "a@test.com", code: "123456" }, options)
        .error,
    ).toBeUndefined();
  });

  it("validates the workspace slug and ignores extra fields", () => {
    const bad = AuthValidator.becomeHost.validate(
      { tenantName: "Acme", tenantSlug: "-Bad Slug-" },
      options,
    );
    expect(bad.error).toBeDefined();
    const good = AuthValidator.becomeHost.validate(
      { tenantName: "Acme", tenantSlug: "Acme-Stays", platformFeePct: 0 },
      options,
    );
    expect(good.value).toEqual({ tenantName: "Acme", tenantSlug: "acme-stays" });
  });

  it.each([
    { name: "a full profile", schema: AuthValidator.profile, body: { name: "Ada Obi", jobTitle: "Founder" }, valid: true },
    { name: "a blank name", schema: AuthValidator.profile, body: { name: "  ", jobTitle: "Founder" }, valid: false },
    { name: "an unknown company size", schema: AuthValidator.becomeHost, body: { tenantName: "Acme", tenantSlug: "acme", companySize: "3" }, valid: false },
    { name: "a short reset password", schema: AuthValidator.passwordResetConfirm, body: { token: "t", password: "short" }, valid: false },
  ])("checks $name", ({ schema, body, valid }) => {
    expect(schema.validate(body, options).error === undefined).toBe(valid);
  });
});
