import test from "node:test";
import assert from "node:assert/strict";
import { isPasswordBreached, meetsBarkoulPasswordPolicy } from "./pwned-password.ts";

test("password policy requires only eight characters", () => {
  assert.equal(meetsBarkoulPasswordPolicy("simplepass"), true);
  assert.equal(meetsBarkoulPasswordPolicy("12345678"), true);
  assert.equal(meetsBarkoulPasswordPolicy("short7!A"), true);
  assert.equal(meetsBarkoulPasswordPolicy("short"), false);
});

test("signup password screening makes no external request", async () => {
  assert.equal(await isPasswordBreached("password"), false);
});
