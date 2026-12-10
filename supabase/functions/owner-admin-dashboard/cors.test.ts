import assert from "node:assert/strict";
import test from "node:test";
import {
  ALLOWED_OWNER_DASHBOARD_ORIGINS,
  isAllowedOwnerDashboardOrigin,
  ownerDashboardCorsHeaders,
  ownerDashboardJsonResponse,
  ownerDashboardPreflightResponse,
} from "./cors.ts";

test("allows only the explicitly configured web and Capacitor origins", () => {
  assert.deepEqual([...ALLOWED_OWNER_DASHBOARD_ORIGINS], [
    "https://hadanizakaria08-svg.github.io",
    "https://barkoul.ma",
    "https://www.barkoul.ma",
    "capacitor://localhost",
    "http://localhost",
    "https://localhost",
    "http://localhost:5173",
    "http://tauri.localhost",
  ]);
  for (const origin of ALLOWED_OWNER_DASHBOARD_ORIGINS) {
    assert.equal(isAllowedOwnerDashboardOrigin(origin), true);
    assert.equal(ownerDashboardCorsHeaders(origin)["Access-Control-Allow-Origin"], origin);
  }
});

test("allows the configured Tauri development and Windows production origins", () => {
  for (const origin of ["http://localhost:5173", "http://tauri.localhost"]) {
    assert.equal(isAllowedOwnerDashboardOrigin(origin), true);
    assert.equal(ownerDashboardCorsHeaders(origin)["Access-Control-Allow-Origin"], origin);
  }
});

test("rejects lookalike, untrusted, and null-like browser origins", () => {
  for (const origin of [
    "https://hadanizakaria08-svg.github.io.evil.example",
    "https://evil.example",
    "https://barkoul.ma.evil.example",
    "https://www.barkoul.ma.evil.example",
    "http://localhost.evil.example",
    "null",
  ]) {
    assert.equal(isAllowedOwnerDashboardOrigin(origin), false);
    assert.equal(ownerDashboardCorsHeaders(origin)["Access-Control-Allow-Origin"], undefined);
  }
});

test("OPTIONS preflight returns 204 with the exact allowed origin", async () => {
  const response = ownerDashboardPreflightResponse("capacitor://localhost");
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "capacitor://localhost");
  assert.equal(response.headers.get("Access-Control-Allow-Methods"), "POST, OPTIONS");
  assert.equal(response.headers.get("Vary"), "Origin");
  assert.equal(await response.text(), "");
});

test("OPTIONS preflight rejects an untrusted origin", () => {
  const response = ownerDashboardPreflightResponse("https://attacker.example");
  assert.equal(response.status, 403);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
});

test("POST JSON responses retain CORS headers without wildcard access", async () => {
  const response = ownerDashboardJsonResponse({ ok: true }, 200, "https://hadanizakaria08-svg.github.io");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://hadanizakaria08-svg.github.io");
  assert.equal(response.headers.get("Content-Type"), "application/json; charset=utf-8");
  assert.notEqual(response.headers.get("Access-Control-Allow-Origin"), "*");
  assert.deepEqual(await response.json(), { ok: true });
});

test("does not emit wildcard CORS and varies cached responses by Origin", () => {
  const headers = ownerDashboardCorsHeaders("https://hadanizakaria08-svg.github.io");
  assert.notEqual(headers["Access-Control-Allow-Origin"], "*");
  assert.equal(headers.Vary, "Origin");
  assert.equal(headers["Access-Control-Allow-Methods"], "POST, OPTIONS");
  assert.match(headers["Access-Control-Allow-Headers"], /authorization/);
});

test("allows origin-less server requests without granting browser access", () => {
  assert.equal(isAllowedOwnerDashboardOrigin(null), true);
  assert.equal(ownerDashboardCorsHeaders(null)["Access-Control-Allow-Origin"], undefined);
});
