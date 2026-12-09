# Security intake review — FastAPI Production Auth Gateway
Date: 2026-12-09
Project: Barkoul.ma / Shield X isolated lab
Disposition: ORIGINAL QUARANTINED; SELECTED SECURITY IDEAS ONLY

## Critical disposition
Do NOT run, deploy, or connect this sample to Barkoul or Supabase. Despite its title, this is a standalone authentication service with its own users table, SQLite database, password hashes, and custom bearer-token format. It is not a safe drop-in replacement for the existing Supabase Auth architecture. The default database filename is auth_prod.db; executing it in an unintended working directory can create a misleading local database. The code has not been executed.

## Potentially useful ideas (not copied as production implementation)
- Security response headers: nosniff, frame denial, restrictive referrer policy, and no-store for sensitive responses. Must be reconciled with Barkoul's existing CSP, framing needs, and deployment-level HTTPS configuration.
- Password hashing example uses PBKDF2-HMAC-SHA256 with per-user random salt and constant-time comparison. Do not migrate or duplicate Barkoul password storage; Supabase Auth owns credentials.
- Failed-login counting and temporary throttling as a concept. Must be implemented at a trusted server/API boundary, atomically, with shared storage, expiry, account-aware controls, and protection against attacker-induced lockout.
- Disabling public API docs in production can reduce information exposure but is not an authorization control.

## Security and architecture issues
1. Creates a separate users database and registration/login system. This fragments identity, roles, recovery, passkeys, sessions, and audit history; conflicts with the existing Supabase Auth architecture.
2. Custom HMAC token format is hand-rolled rather than a maintained, standards-based session/token implementation. It has no issuer, audience, issued-at, token ID, key rotation, revocation, or role/authorization claims. The profile endpoint only proves possession of this token.
3. No authorization model: no admin/driver/owner role checks, no user status checks, and no resource-level access control.
4. Public /register endpoint permits arbitrary account creation; no email verification, abuse controls beyond IP throttling, or registration policy.
5. IP throttling is per IP only, and a shared/NAT IP can cause collateral lockout. The reset/expiry behavior is simplistic. SQLite transaction behavior and concurrent requests need explicit testing; there is no distributed rate-limit store.
6. request.client.host is only correct if proxy topology is understood. Forwarded headers must never be trusted from arbitrary clients; configure trusted proxy hops at the edge.
7. HSTS decision trusts request scheme or an incoming x-forwarded-proto header. If the app is directly reachable, a client can spoof this header; configure HTTPS/HSTS at a trusted edge instead.
8. SQLite file creation and DB_PATH are not isolated from production by code. No backup, migration, encryption-at-rest, retention, file permissions, or recovery plan.
9. Password policy is minimal (length only); no breached-password checks, password reset, MFA/passkey support, or credential lifecycle controls.
10. Error handling, audit logging, CORS/CSRF policy, request size limits, dependency pinning, and operational monitoring are not addressed.
11. PBKDF2 work factor must be benchmarked for the actual environment and use a maintained password-auth system; avoid custom password verification in Barkoul.
12. Token parsing needs strict size/format validation and robust key management. Catch-all exception handling hides operational distinctions; token revocation is absent.

## Safe Shield X extraction
- Add a reviewed checklist for response security headers, ensuring no conflict with the current CSP and HTTPS configuration.
- Treat authentication failures as security telemetry inputs only; enforce throttling through the existing trusted auth provider/edge, not this sample.
- Add architecture guardrail: Supabase Auth remains the source of truth for identity; do not create a second user/password store.
- Add a test requirement for admin/driver/owner authorization, session revocation, trusted-proxy IP handling, and response-header verification.
- Keep all logs redacted: never log passwords, bearer tokens, cookies, secret keys, or raw biometric/document material.

## Required gates before implementation
- Review current headers/CSP and hosting topology.
- Verify Supabase Auth remains the sole credential authority.
- Design server-side authorization and rate limiting against an isolated test backend.
- Test spoofed proxy headers, lockout/DoS edge cases, concurrency, token/session revocation, and role escalation.
- Confirm no production database, secret, or customer data is referenced.
- Independent security review and explicit owner approval before merge/deployment.

## Final decision
Archive the submitted source as inert text. Do not execute or import it. Accept only the architecture and checklist ideas listed above for future design; do not deploy the FastAPI gateway, SQLite schema, password tables, or custom token functions. No production changes were made.
