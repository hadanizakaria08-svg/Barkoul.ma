# Barkoul.ma — Admin RBAC rollout (review required)

Status: design/audit only. This document does not change the live database or deploy any Edge Function.

## Verified current state

- The live project is `ajvpinnumhazuyziphwn` (Postgres 17); a separate project named `Barkoul-test` exists.
- `public.profiles.role` currently permits only `user`, `driver`, `owner`, and `admin`.
- `public.admin_users` contains only `user_id` and `created_at`; it has no department/permission assignment.
- `private.is_admin()` currently returns true when the signed-in profile has `role = 'admin'`.
- Current RLS policies use this broad admin predicate for sensitive reads, including profiles, driver documents, admin audit log, role requests, cargo reads and commission reads.
- The existing `owner-admin-dashboard` Edge Function checks a single hard-coded owner UUID and uses the service-role client to return all admin datasets. It does not authorize delegated roles.
- The actual React `AdminRoom.tsx` currently gates the complete dashboard on `profileRole === 'admin'`; its data-loading functions and privileged actions also use the broad admin role.
- The HTML preview's role selector is a visual simulation only. It is not an authorization boundary.

## Target role matrix

| Role | Allowed scope |
|---|---|
| `super_admin` | All administrative areas; assign/revoke delegated admin roles; platform settings |
| `trip_manager` | Cargo and trip operations; no identity-document access, commissions or security logs |
| `account_manager` | Basic account/profile administration; no private driver documents or payment records |
| `verification_manager` | Role activation requests and driver-document review |
| `finance_manager` | Commission ledger and payment recording only |
| `security_auditor` | Read-only audit/security events |
| `support_agent` | Negotiation/support metadata; no direct access to document storage or finance |

The owner remains the only `super_admin`. Delegated roles must be assigned explicitly and never inferred from user-editable profile metadata.

## Required implementation before activation

1. Add a private-schema admin-role assignment table with a constrained role enum/check, actor, timestamp, and revocation metadata. Do not expose it through the Data API.
2. Add narrowly scoped permission-check helpers in the non-exposed `private` schema. Lock down EXECUTE grants. Do not trust `user_metadata` or client-selected role values.
3. Replace broad `private.is_admin()` use on sensitive tables/functions with per-permission predicates. Preserve owner/driver/shipper participant policies and public open-cargo display access.
4. Split the all-data `owner-admin-dashboard` endpoint into permission-scoped responses. It must verify the caller with `auth.getUser(token)` and must never return unrelated tables to a delegated role.
5. Protect every privileged RPC independently (document review, role activation, commission recording, account deletion, settings). Hiding a section in React is not security.
6. Update `AdminRoom.tsx` to load the caller's server-authorized permissions and render only permitted sections. On permission lookup failure, fail closed.
7. Add tests for each role: allowed read/action, denied read/action, cross-role IDOR, revoked role, unauthenticated request, and owner-only role assignment.
8. Run Supabase security advisors and SQL/RLS integration tests against the isolated test project. Review results and take a backup before any production rollout.

## Safety boundary

Do not apply SQL, deploy Edge Functions, modify production secrets, or merge this change as part of this audit. The current broad-admin model and service-role dashboard must remain unchanged until the complete replacement is tested end-to-end in `Barkoul-test` and the owner approves production rollout.
