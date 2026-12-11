import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getSourceMapMode } from "./build.mjs";

test("production builds do not publish source maps", () => {
  assert.equal(getSourceMapMode(false), false);
});

test("development watch builds retain inline source maps for debugging", () => {
  assert.equal(getSourceMapMode(true), "inline");
});

test("static entry point keeps a restrictive browser security policy", async () => {
  const html = await readFile(new URL("../apps/web/index.html", import.meta.url), "utf8");
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] ?? "";
  assert.ok(policy, "Content Security Policy meta tag must exist");
  for (const directive of [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "script-src 'self'",
    "form-action 'self'",
    "upgrade-insecure-requests"
  ]) {
    assert.ok(policy.includes(directive), `Missing CSP directive: ${directive}`);
  }
  assert.doesNotMatch(policy, /(?:script-src|style-src)[^;]*'unsafe-(?:inline|eval)'/);
});
