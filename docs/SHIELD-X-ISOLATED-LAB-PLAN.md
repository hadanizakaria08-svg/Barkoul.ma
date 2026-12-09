# Barkoul Shield X — Isolated Interface Lab

## Objective
Build and test the security console on a dedicated development branch and isolated preview, before any reviewed changes are brought into the known Barkoul interface.

## Isolation rules
- This branch is a development/test line only. Do not merge it or deploy it to the production Pages project.
- Do not connect the lab to production Supabase, production customer records, driver documents, credentials, or secrets.
- Use synthetic fixtures and a separate disposable test backend only. If no isolated backend exists, keep the interface in mock-data mode.
- Do not publish a secret URL as the only access control. The lab must require server-verified authentication and an explicit admin role; deny by default.
- Keep lab routes out of the production navigation and public sitemap. This reduces discovery but is not a security boundary.
- Use preview deployment access controls if supported by the current provider plan. If unavailable, do not publish the preview publicly; use local/mock testing instead.
- No DNS, production settings, database migrations, Edge Function deployment, paid service, or production data changes without explicit approval.

## Lab interface
Create a separate admin-only security console with mock telemetry panels:
1. Fortress Firewall — request screening, rate-limit outcomes, CSP/security-header status.
2. Threat Radar — correlated network, identity, storage, database, deployment and decoy events.
3. Pegasus threat model — defensive checklist for patch hygiene, phishing-resistant authentication, session protection and incident response; no spyware or device-compromise claims.
4. Submarine/aircraft radar metaphor — software event correlation only; no physical radar or RF interception claims.
5. Armored data vault — RLS test results, storage access checks, backup/restore drill status and reversible quarantine workflow.
6. Phantom Room — synthetic decoy access events only.
7. Evidence Chain — append-only event timeline with integrity verification status.

Every panel must show one of: MOCK DATA, TESTED IN LAB, or VERIFIED LIVE. Never show VERIFIED LIVE without a successful end-to-end test and recorded evidence.

## Test gates before integration
- Build and type-check pass.
- No production credentials or endpoints appear in the lab bundle.
- Unauthenticated users and non-admin users are denied server-side.
- Direct URL access does not bypass authorization.
- All decoy records are synthetic.
- Rate limiting is enforced server-side.
- RLS and storage authorization tests pass against the isolated test backend.
- Backup restore and rollback are demonstrated, not merely configured.
- Security review confirms no secrets or sensitive data in logs.

## Integration procedure
After all gates pass, open a review PR from this lab branch into the designated integration branch. Review the diff and checks. Merge only after explicit owner approval. Integrate the tested capabilities into the existing known Barkoul UI without exposing lab routes or navigation. Re-run build, authorization, RLS, and regression tests. Production deployment remains a separate, explicitly approved step.

## Current status
Branch created for isolated development. This document defines the isolation contract; it does not claim that a separate backend, access-restricted preview, WAF, radar, or production security control is already deployed.
