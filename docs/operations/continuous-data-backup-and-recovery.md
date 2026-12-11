# Barkoul.ma Continuous Data Backup and Recovery

## Status and safety boundary

This document defines the required backup/recovery contract. It does **not** claim that production backups are already running. No production database, user records, authentication settings, storage buckets, DNS, or secrets are changed by this change.

A backup is considered real only after it is written to a separate failure domain, its checksum is verified, its retention is enforced, and a restore drill succeeds.

## Required data lifecycle

1. Accept a change only after server-side authorization and schema validation.
2. Preserve the last known-good state before publishing a replacement.
3. Write a versioned snapshot/backup record with an immutable identifier, creation time, schema version, source, checksum, and status.
4. Verify the written copy by reading it back and recomputing its checksum.
5. Publish the new version only after verification succeeds.
6. On corruption, quarantine the damaged version; never overwrite or delete the last known-good copy.
7. Restore into a staging area, validate it against current schema and business invariants, then promote through an audited, authorized operation.
8. Keep repaired data as a new version. Preserve the original, damaged copy, repair report, and provenance for investigation.

## Minimum copy strategy

- **Live primary:** active application database.
- **Recovery copy A:** independently stored, encrypted snapshot.
- **Recovery copy B:** a second independently stored copy with separate credentials/access boundary.
- **Version history:** immutable change/snapshot manifests and checksums.
- **Quarantine:** isolated damaged or untrusted records, inaccessible to normal application reads.

Copies A and B must not share the same database, bucket credentials, or deletion authority with the primary. At least one copy should be protected against overwrite/deletion by the application runtime.

## Continuous operation

- Schedule snapshots and capture supported change events.
- Verify checksums after every write.
- Run periodic restore drills into an isolated staging environment.
- Alert on missed snapshots, checksum mismatches, retention failures, and restore failures.
- Record each operation in the security evidence/audit chain without placing personal or cargo contents in logs.

## Recovery rules

- Never "repair" by guessing missing names, prices, routes, identities, or documents.
- Prefer the newest verified snapshot that passes schema and business validation.
- If no trustworthy source exists, quarantine the record and request authorized review.
- Do not expose quarantined records to customers, drivers, or public queries.
- Never restore authentication secrets, service-role keys, or private credentials into client code or Git.

## Rollout gates

### Gate 0 — inventory (required before any backup job)
Identify the exact production tables, storage buckets, retention/legal needs, data classifications, and restore dependencies. Confirm the recovery point objective (RPO) and recovery time objective (RTO).

### Gate 1 — independent storage
Select an encrypted off-database destination with separate credentials and a no-cost quota that is actually sufficient. If no suitable zero-cost destination exists, stop and report the limitation; do not silently fall back to the same database or public Git repository.

### Gate 2 — implementation
Implement server-side scheduled snapshots/change capture, immutable manifests, checksum verification, retention controls, and least-privilege access. Secrets remain in server-side secret storage only.

### Gate 3 — restore testing
Restore a copy into an isolated staging project, validate row counts and business invariants, and test rollback. Do not run a destructive restore against production as a test.

### Gate 4 — activation
Only activate production schedules after an explicit review of the table inventory, destination, access policies, retention, and restore evidence.

## Current constraints

The connected project is on the Supabase Free plan and no independent backup destination has been approved or configured. Therefore this change establishes the safety contract only; it does not create a false claim of multiple production copies. Supabase dashboard backups or a second copy in the same database are not substitutes for independently stored backups.

## Acceptance checklist

- [ ] Two independent encrypted copies exist outside the primary database.
- [ ] Backup writes are versioned and immutable to the application runtime.
- [ ] Checksums pass on read-back.
- [ ] Retention and deletion protection are tested.
- [ ] A staging restore succeeds from each copy.
- [ ] Recovery selects only verified versions.
- [ ] Quarantine and repair provenance are audited.
- [ ] No production change occurs before explicit approval.
