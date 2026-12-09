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
    metadata: { attemptCount: 3, routeFingerprint: "abcdef0123456789", statusCode: 401 }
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
