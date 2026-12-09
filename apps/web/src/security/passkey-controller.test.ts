import test from "node:test";
import assert from "node:assert/strict";
import {
  PASSKEY_ALLOWED_ORIGIN,
  evaluatePasskeyEnvironment,
  passkeySecurityController,
} from "./passkey-controller.ts";

test("passkey ceremonies remain disabled on unconfigured origins", () => {
  assert.deepEqual(evaluatePasskeyEnvironment({
    origin: "https://barkoul.ma", secure: true, supported: true,
  }), { allowed: false, reason: "origin_mismatch" });
  assert.deepEqual(evaluatePasskeyEnvironment({
    origin: PASSKEY_ALLOWED_ORIGIN, secure: false, supported: true,
  }), { allowed: false, reason: "insecure" });
  assert.deepEqual(evaluatePasskeyEnvironment({
    origin: PASSKEY_ALLOWED_ORIGIN, secure: true, supported: false,
  }), { allowed: false, reason: "unsupported" });
});

test("central sign-in controller verifies a session and returns its authenticated user", async () => {
  let signInCalls = 0;
  const client = {
    auth: {
      signInWithPasskey: async () => { signInCalls++; return { error: null }; },
      getSession: async () => ({ data: { session: { user: { id: "verified-user" } } }, error: null }),
      passkey: { list: async () => ({ data: [], error: null }), delete: async () => ({ error: null }) },
      registerPasskey: async () => ({ data: { id: "new-key" }, error: null }),
    },
  };
  const user = await passkeySecurityController.signIn(client, {
    origin: PASSKEY_ALLOWED_ORIGIN, secure: true, supported: true,
  });
  assert.equal(signInCalls, 1);
  assert.deepEqual(user, { id: "verified-user" });
});

test("central controller propagates authentication errors and fails closed without a session", async () => {
  const noSession = {
    auth: {
      signInWithPasskey: async () => ({ error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      passkey: { list: async () => ({ data: [], error: null }), delete: async () => ({ error: null }) },
      registerPasskey: async () => ({ data: null, error: null }),
    },
  };
  await assert.rejects(() => passkeySecurityController.signIn(noSession, {
    origin: PASSKEY_ALLOWED_ORIGIN, secure: true, supported: true,
  }), /without an authenticated session/);
});
