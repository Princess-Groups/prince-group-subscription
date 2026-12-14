import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { passwordResetDestination, passwordResetSchema } from "./password-recovery";

describe("password recovery", () => {
  it("requires matching passwords", () => {
    assert.equal(passwordResetSchema.safeParse({ password: "Member#2026", confirmPassword: "Other#2026" }).success, false);
    assert.equal(passwordResetSchema.safeParse({ password: "Member#2026", confirmPassword: "Member#2026" }).success, true);
  });
  it("requires at least six password characters", () => {
    assert.equal(passwordResetSchema.safeParse({ password: "abc12", confirmPassword: "abc12" }).success, false);
  });
  it("returns reset links to the published website", () => {
    assert.equal(passwordResetDestination("https://prince-group-subscription.lovable.app/auth"), "https://prince-group-subscription.lovable.app/reset-password");
  });
  it("never redirects recovery to an unrelated website", () => {
    assert.equal(passwordResetDestination("https://evil.example/reset-password"), "https://prince-group-subscription.lovable.app/reset-password");
    assert.equal(passwordResetDestination("https://prince-group-subscription.lovable.app.evil.example"), "https://prince-group-subscription.lovable.app/reset-password");
  });
});