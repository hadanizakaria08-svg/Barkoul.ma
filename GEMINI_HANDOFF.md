# Barkoul.ma — Gemini Development Handoff

This branch is an isolated development copy for work with Google Gemini.

## Branch
`gemini-development-copy-2026-12-16`

## Project
Barkoul.ma is an Arabic RTL Moroccan freight marketplace connecting cargo owners/customers with road transport drivers.

## Non-negotiable safeguards
- Work ONLY on this branch. Do not push changes to `main`, merge, deploy, or change production configuration without the owner's explicit approval.
- Preserve all existing project data, accounts, migrations, and working features. Never delete or reset production data.
- Do not expose, commit, print, or replace secrets, API keys, service-role keys, passwords, or environment files. Use local environment variables and placeholders.
- Admin sign-in account: `hadanizakaria08@gmail.com`.
- Public contact/customer-service email: `contact.barkoul@gmail.com`. These addresses have different purposes; do not swap them.
- Keep administrator authorization enforced server-side/database-side. Never grant admin rights based only on a client-side email comparison.
- Keep WebAuthn/passkeys disabled until the final domain and Supabase relying-party/origin settings are verified.
- Keep the Moroccan map geographically accurate; do not distort or replace it without visual validation.
- Keep Arabic RTL layout, blue/white visual direction, separate driver/customer experiences, and the admin console.
- No paid services, subscriptions, or infrastructure changes. Budget constraint: 0 MAD.

## First tasks for Gemini
1. Inspect the repository structure, package scripts, current branch, and recent changes.
2. Read existing documentation and environment-variable examples before editing.
3. Run available tests/build checks and report the exact results.
4. Diagnose the current login/admin-console routing without changing production data or credentials.
5. Propose minimal, reviewable fixes as commits on this branch only.
6. Do not claim the live domain works unless it has been independently tested.

## Required handoff report
Before any merge or deployment, report:
- files changed and why;
- commands/tests run and their actual results;
- security and data impact;
- any environment variables required (names only, never values);
- screenshots or preview URL if available;
- remaining blockers.

## Suggested Gemini instruction
"Read GEMINI_HANDOFF.md first. Inspect the codebase before editing. Work only on this branch. Preserve production data and secrets. Make small changes, run the available checks, and explain every change. Do not merge or deploy."
