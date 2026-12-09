import test from "node:test";
import assert from "node:assert/strict";
import {
  inspectShieldRequest,
  redactShieldEvidence,
  ShieldEvidenceLedger
} from "./inspection-engine.mjs";

test("ordinary Arabic freight search and benign online parameter are not flagged", () => {
  const result = inspectShieldRequest({
    method: "GET",
    path: "/cargo/search?origin=Casablanca&destination=Marrakech"
  });
  assert.equal(result.accepted, true);
  assert.equal(result.severity, "normal");
  assert.deepEqual(result.findings, []);
  assert.equal(result.action, "observe-only");
  assert.deepEqual(inspectShieldRequest({ path: "/?status=online" }).findings, []);
});

test("SQL injection probe is detected without blocking", () => {
  const result = inspectShieldRequest({
    method: "POST",
    path: "/api/search",
    body: "' OR 1=1 --"
  });
  assert.equal(result.severity, "high");
  assert.equal(result.findings[0].ruleId, "SX-SQL-001");
  assert.equal(result.action, "observe-only");
  assert.equal("body" in result, false);
});

test("encoded path traversal is detected", () => {
  const result = inspectShieldRequest({ path: "/files/%2e%2e%2fetc%2fpasswd" });
  assert.ok(result.findings.some(item => item.ruleId === "SX-PATH-001"));
});

test("script and command injection probes are classified", () => {
  const xss = inspectShieldRequest({ path: "/?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E" });
  const command = inspectShieldRequest({ method: "POST", path: "/submit", body: "x; whoami" });
  assert.ok(xss.findings.some(item => item.ruleId === "SX-XSS-001"));
  assert.ok(command.findings.some(item => item.ruleId === "SX-CMD-001"));
});

test("raw body is represented only by its length and never by content or digest", () => {
  const secretFixture = "synthetic-password=never-store-this";
  const result = inspectShieldRequest({ method: "POST", path: "/login", body: secretFixture });
  assert.equal(result.bodyLength, secretFixture.length);
  assert.equal("bodyDigest" in result, false);
  assert.equal(JSON.stringify(result).includes(secretFixture), false);
});

test("request size is bounded and truncation is visible", () => {
  const result = inspectShieldRequest({ path: "/" + "a".repeat(3000), body: "x".repeat(9000) });
  assert.equal(result.truncated, true);
  assert.equal(result.bodyLength, 8192);
});

test("invalid input shape is rejected safely", () => {
  assert.throws(() => inspectShieldRequest("GET /"), TypeError);
  assert.equal(inspectShieldRequest({ path: "http://[" }).accepted, false);
});

test("evidence redaction removes sensitive keys and omits nested values", () => {
  assert.deepEqual(redactShieldEvidence({
    event: "probe",
    phone: "+212600000000",
    authorization: "Bearer synthetic",
    nested: { secret: "x" }
  }), {
    event: "probe",
    phone: "[REDACTED]",
    authorization: "[REDACTED]",
    nested: "[OMITTED]"
  });
});

test("evidence ledger verifies order and detects modification", () => {
  const ledger = new ShieldEvidenceLedger();
  ledger.append({ event: "synthetic-probe", bodyDigest: "abc123" }, "2026-11-25T00:00:00.000Z");
  ledger.append({ event: "reviewed", severity: "high" }, "2026-11-25T00:00:01.000Z");
  const entries = ledger.export();
  assert.equal(ShieldEvidenceLedger.verify(entries), true);
  assert.equal(entries[0].event.bodyDigest, "[REDACTED]");
  entries[1].event.event = "modified";
  assert.equal(ShieldEvidenceLedger.verify(entries), false);
});

test("invalid evidence timestamps are rejected", () => {
  const ledger = new ShieldEvidenceLedger();
  assert.throws(() => ledger.append({ event: "test" }, "not-a-date"), TypeError);
});
import test from "node:test";
import assert from "node:assert/strict";
import {
  createSecurityEvent,
  pseudonymizeSubject,
  FailedLoginObserver,
  createBackupManifest,
  verifyBackupManifest,
  QuarantineRegistry
} from "./defensive-control-plane.mjs";

const KEY = "synthetic-lab-key-with-at-least-32-bytes";
const SUBJECT = pseudonymizeSubject("synthetic-user-17", KEY);

test("subject pseudonyms are stable and do not reveal the source identity", () => {
  assert.equal(SUBJECT, pseudonymizeSubject("synthetic-user-17", KEY));
  assert.match(SUBJECT, /^sub_[a-f0-9]{32}$/);
  assert.ok(!SUBJECT.includes("synthetic-user"));
  assert.throws(() => pseudonymizeSubject("user", "short"), TypeError);
});

test("event envelope accepts allowlisted metadata and redacts by omission", () => {
  const event = createSecurityEvent({
    source: "auth", eventType: "login_failed", severity: "medium",
    subjectPseudonym: SUBJECT, decision: "observe-only",
    metadata: { attemptCount: 3, routeFingerprint: "abc123", statusCode: 401 }
  }, "2026-12-09T10:00:00.000Z");
  assert.equal(event.metadata.attemptCount, 3);
  assert.equal("password" in event.metadata, false);
  assert.throws(() => createSecurityEvent({
    source: "auth", eventType: "login_failed", severity: "high",
    subjectPseudonym: SUBJECT, decision: "observe-only",
    metadata: { password: "never-store" }
  }, "2026-12-09T10:00:00.000Z"), TypeError);
});

test("decoy events must be explicitly synthetic", () => {
  assert.throws(() => createSecurityEvent({
    source: "decoy", eventType: "decoy_access", severity: "high",
    subjectPseudonym: SUBJECT, decision: "recommend-review",
    metadata: { synthetic: false }
  }, "2026-12-09T10:00:00.000Z"), TypeError);
});

test("failed login observer recommends edge throttling but never enforces it", () => {
  const observer = new FailedLoginObserver({ limit: 3, windowMs: 10_000, maxSubjects: 100 });
  assert.equal(observer.recordFailure(SUBJECT, 1_000).decision, "observe-only");
  assert.equal(observer.recordFailure(SUBJECT, 2_000).decision, "observe-only");
  const result = observer.recordFailure(SUBJECT, 3_000);
  assert.equal(result.decision, "recommend-temporary-edge-throttle");
  assert.equal(result.enforced, false);
  observer.recordSuccess(SUBJECT);
  assert.equal(observer.subjectCount, 0);
});

test("failed login observer expires old attempts and bounds subjects", () => {
  const observer = new FailedLoginObserver({ limit: 2, windowMs: 2_000, maxSubjects: 100 });
  observer.recordFailure(SUBJECT, 1_000);
  assert.equal(observer.recordFailure(SUBJECT, 4_000).attemptsInWindow, 1);
  assert.throws(() => observer.recordFailure("raw-ip-127.0.0.1", 5_000), TypeError);
});

test("backup manifest detects modification without storing backup bytes", () => {
  const content = "synthetic backup snapshot";
  const manifest = createBackupManifest({
    backupId: "lab-backup-001", sourceVersion: "fixture-v1",
    content, createdAtUtc: "2026-12-09T10:00:00.000Z"
  });
  assert.equal(verifyBackupManifest(manifest, content), true);
  assert.equal(verifyBackupManifest(manifest, content + "-changed"), false);
  assert.equal("content" in manifest, false);
});

test("quarantine registry holds only hashes and requires independent clean verification", () => {
  const registry = new QuarantineRegistry();
  const fingerprint = "a".repeat(64);
  const record = registry.quarantine({ assetId: "synthetic-doc-01", fingerprint, reason: "integrity_mismatch" });
  assert.equal(record.status, "quarantined");
  assert.deepEqual(registry.release("synthetic-doc-01", { clean: true, sha256: "b".repeat(64) }), {
    released: false, status: "quarantined"
  });
  assert.deepEqual(registry.release("synthetic-doc-01", { clean: true, sha256: fingerprint }), {
    released: true, status: "verified-clean"
  });
});
