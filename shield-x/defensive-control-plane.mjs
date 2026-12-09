import { createHash, createHmac, randomUUID } from "node:crypto";

const SOURCES = new Set(["auth", "edge", "storage", "database", "backup", "decoy", "runtime"]);
const EVENT_TYPES = new Set([
  "login_failed", "login_succeeded", "rate_limit_observed", "decoy_access",
  "backup_manifest_created", "integrity_check_failed", "module_isolated", "module_recovered"
]);
const SEVERITIES = new Set(["info", "low", "medium", "high", "critical"]);
const DECISIONS = new Set(["observe-only", "recommend-review", "recommend-temporary-edge-throttle"]);
const META_KEYS = new Set([
  "ruleId", "routeFingerprint", "statusCode", "attemptCount", "windowSeconds",
  "assetKind", "backupId", "checksum", "reasonCode", "synthetic"
]);
const REASONS = new Set(["integrity_mismatch", "malware_suspected", "unexpected_write", "manual_review"]);

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const isUtcIso = (value) => typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value) &&
  Number.isFinite(Date.parse(value));

/** Produce a stable pseudonym without retaining the original username or IP. */
export function pseudonymizeSubject(subject, secret) {
  if (typeof subject !== "string" || subject.length < 1 || subject.length > 256) {
    throw new TypeError("Subject must be a bounded non-empty string");
  }
  if (!(typeof secret === "string" || Buffer.isBuffer(secret)) || Buffer.byteLength(secret) < 32) {
    throw new TypeError("Pseudonym key must contain at least 32 bytes");
  }
  return "sub_" + createHmac("sha256", secret).update(subject, "utf8").digest("hex").slice(0, 32);
}

/**
 * Strict, minimized event envelope. Unknown metadata is dropped by rejection;
 * secrets, credentials, raw IPs, document contents and biometrics are not accepted.
 */
export function createSecurityEvent(input, now = new Date().toISOString()) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Event must be an object");
  if (!SOURCES.has(input.source) || !EVENT_TYPES.has(input.eventType) ||
      !SEVERITIES.has(input.severity) || !DECISIONS.has(input.decision)) {
    throw new TypeError("Unsupported event classification");
  }
  if (!isUtcIso(now)) throw new TypeError("Timestamp must be UTC ISO-8601");
  if (typeof input.subjectPseudonym !== "string" || !/^sub_[a-f0-9]{32}$/.test(input.subjectPseudonym)) {
    throw new TypeError("A pseudonymized subject is required");
  }
  const metadata = {};
  const raw = input.metadata ?? {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new TypeError("Metadata must be an object");
  for (const [key, value] of Object.entries(raw).slice(0, 16)) {
    if (!META_KEYS.has(key)) throw new TypeError("Metadata key is not allowlisted");
    if (["ruleId", "routeFingerprint", "backupId", "checksum", "reasonCode", "assetKind"].includes(key)) {
      if (typeof value !== "string" || value.length > 96) throw new TypeError("Invalid metadata string");
      const valid =
        (key === "ruleId" && /^[A-Z0-9_-]{2,48}$/.test(value)) ||
        (key === "routeFingerprint" && /^[a-f0-9]{16,64}$/.test(value)) ||
        (key === "backupId" && /^[a-zA-Z0-9_-]{3,80}$/.test(value)) ||
        (key === "checksum" && /^[a-f0-9]{64}$/.test(value)) ||
        (key === "reasonCode" && REASONS.has(value)) ||
        (key === "assetKind" && /^(document|image|backup|module|record)$/.test(value));
      if (!valid) throw new TypeError("Metadata string does not match its allowlisted format");
      metadata[key] = value;
    } else if (["statusCode", "attemptCount", "windowSeconds"].includes(key)) {
      if (!Number.isInteger(value) || value < 0 || value > 1_000_000) throw new TypeError("Invalid numeric metadata");
      metadata[key] = value;
    } else if (key === "synthetic" && typeof value === "boolean") {
      metadata[key] = value;
    } else {
      throw new TypeError("Metadata value type is not allowed for this key");
    }
  }
  if (input.eventType === "decoy_access" && metadata.synthetic !== true) {
    throw new TypeError("Decoy events must be explicitly synthetic");
  }
  return Object.freeze({
    eventId: randomUUID(),
    occurredAtUtc: now,
    source: input.source,
    eventType: input.eventType,
    severity: input.severity,
    subjectPseudonym: input.subjectPseudonym,
    decision: input.decision,
    metadata: Object.freeze(metadata)
  });
}

/**
 * Bounded sliding-window observer. It emits recommendations only; it never
 * blocks a user, changes an account, or trusts a caller-supplied IP address.
 */
export class FailedLoginObserver {
  #entries = new Map();
  constructor({ limit = 5, windowMs = 60_000, maxSubjects = 10_000 } = {}) {
    if (!Number.isInteger(limit) || limit < 2 || !Number.isInteger(windowMs) || windowMs < 1_000 ||
        !Number.isInteger(maxSubjects) || maxSubjects < 100) throw new TypeError("Invalid observer limits");
    this.limit = limit;
    this.windowMs = windowMs;
    this.maxSubjects = maxSubjects;
  }

  recordFailure(subjectPseudonym, now = Date.now()) {
    if (typeof subjectPseudonym !== "string" || !/^sub_[a-f0-9]{32}$/.test(subjectPseudonym) ||
        !Number.isFinite(now)) throw new TypeError("Invalid pseudonym or timestamp");
    this.#prune(now);
    const previous = this.#entries.get(subjectPseudonym) ?? [];
    const current = previous.filter((stamp) => now - stamp < this.windowMs);
    current.push(now);
    this.#entries.delete(subjectPseudonym);
    this.#entries.set(subjectPseudonym, current);
    while (this.#entries.size > this.maxSubjects) this.#entries.delete(this.#entries.keys().next().value);
    return Object.freeze({
      attemptsInWindow: current.length,
      windowMs: this.windowMs,
      decision: current.length >= this.limit ? "recommend-temporary-edge-throttle" : "observe-only",
      enforced: false
    });
  }

  recordSuccess(subjectPseudonym) {
    if (typeof subjectPseudonym !== "string" || !/^sub_[a-f0-9]{32}$/.test(subjectPseudonym)) {
      throw new TypeError("Invalid subject pseudonym");
    }
    this.#entries.delete(subjectPseudonym);
  }

  #prune(now) {
    for (const [subject, stamps] of this.#entries) {
      const active = stamps.filter((stamp) => now - stamp < this.windowMs);
      if (active.length) this.#entries.set(subject, active);
      else this.#entries.delete(subject);
    }
  }

  get subjectCount() { return this.#entries.size; }
}

/** Hash-only backup manifest. The caller retains backup bytes in its own store. */
export function createBackupManifest({ backupId, sourceVersion, content, createdAtUtc = new Date().toISOString() }) {
  if (typeof backupId !== "string" || !/^[a-zA-Z0-9_-]{3,80}$/.test(backupId)) throw new TypeError("Invalid backup ID");
  if (typeof sourceVersion !== "string" || sourceVersion.length < 1 || sourceVersion.length > 80) throw new TypeError("Invalid source version");
  if (!isUtcIso(createdAtUtc)) throw new TypeError("Timestamp must be UTC ISO-8601");
  if (!(typeof content === "string" || content instanceof Uint8Array)) throw new TypeError("Backup content must be bytes or text");
  const bytes = typeof content === "string" ? Buffer.from(content, "utf8") : Buffer.from(content);
  return Object.freeze({
    backupId,
    sourceVersion,
    createdAtUtc,
    byteLength: bytes.byteLength,
    sha256: sha256(bytes)
  });
}

export function verifyBackupManifest(manifest, content) {
  if (!manifest || typeof manifest !== "object" || !(typeof content === "string" || content instanceof Uint8Array)) return false;
  const bytes = typeof content === "string" ? Buffer.from(content, "utf8") : Buffer.from(content);
  return bytes.byteLength === manifest.byteLength && sha256(bytes) === manifest.sha256;
}

/**
 * Metadata-only quarantine ledger. It does not move, delete, restore, or alter
 * files. Release requires an independent clean verification matching the hash.
 */
export class QuarantineRegistry {
  #records = new Map();

  quarantine({ assetId, fingerprint, reason }) {
    if (typeof assetId !== "string" || !/^[a-zA-Z0-9_-]{3,100}$/.test(assetId)) throw new TypeError("Invalid asset ID");
    if (typeof fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(fingerprint)) throw new TypeError("Expected SHA-256 fingerprint");
    if (!REASONS.has(reason)) throw new TypeError("Unsupported quarantine reason");
    const record = Object.freeze({ assetId, fingerprint, reason, status: "quarantined" });
    this.#records.set(assetId, record);
    return record;
  }

  release(assetId, verification) {
    const record = this.#records.get(assetId);
    if (!record || !verification || verification.clean !== true || verification.sha256 !== record.fingerprint) {
      return Object.freeze({ released: false, status: record?.status ?? "not-found" });
    }
    const released = Object.freeze({ ...record, status: "verified-clean" });
    this.#records.set(assetId, released);
    return Object.freeze({ released: true, status: released.status });
  }

  get(assetId) { return this.#records.get(assetId) ?? null; }
  snapshot() { return [...this.#records.values()]; }
}
