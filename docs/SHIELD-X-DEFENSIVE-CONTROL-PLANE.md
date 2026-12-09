# Shield X defensive control plane — isolated prototype

Status: LAB CODE / NOT CONNECTED TO PRODUCTION

## Purpose
Combine safe concepts extracted from the reviewed UnifiedSecurityGuard and FastAPI gateway samples without introducing a second authentication provider or touching production records.

## Included in this prototype
- HMAC pseudonyms for synthetic subject identifiers; raw usernames and IP addresses are not retained by the observer.
- A strict, allowlisted event envelope with UTC timestamps and scalar metadata only.
- A bounded sliding-window failed-login observer that emits a recommendation only. It never blocks an IP, disables an account, or changes authentication state.
- SHA-256 backup manifests that verify a supplied backup byte stream without storing the backup itself. A hash proves byte consistency against a manifest, not who created the backup; trusted signing and protected storage are still required.
- A metadata-only quarantine registry. It never moves, deletes, overwrites, or restores files; release requires an independent clean verification matching the original fingerprint.

## Explicit exclusions
- No FastAPI auth gateway, SQLite users table, custom bearer tokens, password hashing, or separate identity store.
- No direct Supabase, Cloudflare, production API, production secrets, customer data, or driver documents.
- No automatic IP blocking, account lockout, biometric collection, spyware detection, packet interception, or device control.
- No backup scheduler or storage backend is implemented by this module; it verifies content only when a trusted caller supplies it.
- No production readiness claim. This is a pure Node module for isolated tests and design validation.

## Integration gates
1. Add a server-side adapter only after the hosting architecture and trusted proxy chain are documented.
2. Keep Supabase Auth as the sole identity authority.
3. Store pseudonymization keys in an approved server-side secret manager; never in browser code or source control.
4. Use shared atomic storage for distributed rate-limit decisions; do not rely on per-process memory.
5. Run backup verification and quarantine operations against a disposable test bucket with restore drills.
6. Validate role-based authorization, event retention, concurrency, and false-positive behavior before any operational enforcement.
7. Require owner approval before any production connection, migration, deployment, or data operation.

## Test scope
Tests use synthetic identities, synthetic event metadata, and in-memory objects. Passing tests establish only the behavior of these pure helper functions.
