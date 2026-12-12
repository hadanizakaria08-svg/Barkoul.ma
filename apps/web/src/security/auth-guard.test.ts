import test from "node:test";
import assert from "node:assert/strict";
import { authErrorMessage, clearAuthCooldown, getAuthCooldownRemaining, isAuthRateLimitError, startAuthCooldown } from "./auth-guard.ts";
import { isPasskeyOriginConfigured } from "./passkey-origin.ts";

test("detects Supabase rate limits from status and nested context", () => {
  assert.equal(isAuthRateLimitError({ status: 429 }), true);
  assert.equal(isAuthRateLimitError({ context: { status: 429 } }), true);
  assert.equal(isAuthRateLimitError({ message: "email rate limit exceeded" }), true);
  assert.equal(isAuthRateLimitError({ message: "For security purposes, you can only request this after 30 seconds." }), true);
});

test("maps rate limits and expired recovery tokens to actionable Arabic messages", () => {
  assert.match(authErrorMessage({ context: { status: 429 } }), /طلبات كثيرة/);
  assert.match(authErrorMessage({ message: "One-time token not found" }), /رابط الاستعادة غير صالح/);
  assert.match(authErrorMessage({ message: "Invalid login credentials" }), /كلمة المرور غير صحيحة/);
});

test("cooldown is scoped to normalized email and can be cleared", () => {
  const until = startAuthCooldown("  Test@Example.com  ");
  assert.ok(until > Date.now());
  assert.ok(getAuthCooldownRemaining("test@example.com") > 0);
  assert.equal(getAuthCooldownRemaining("other@example.com"), 0);
  clearAuthCooldown("TEST@example.com");
  assert.equal(getAuthCooldownRemaining("test@example.com"), 0);
});

test("keeps WebAuthn disabled until the final production domain is configured", () => {
  assert.equal(isPasskeyOriginConfigured(), false);
});
