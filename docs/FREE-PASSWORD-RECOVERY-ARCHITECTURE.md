# Barkoul.ma — Free password recovery architecture

## Current verified behavior

- The web client requests a recovery email with Supabase Auth `resetPasswordForEmail`.
- The recovery link is validated by the Supabase Auth session; a URL marker alone is not accepted.
- The user changes the password with `auth.updateUser({ password })`, then the client signs out.
- The client has a short local cooldown, but this is not server-side abuse protection and can be bypassed.
- The current email delivery path can be rate-limited by the Auth email provider. The password update itself is not a paid operation.
- No independent mail server, verified sender domain, SMTP credentials, or production recovery backend is currently configured in this repository.

## Target responsibility split

1. **Barkoul Security Controller (policy owner):** orchestrates recovery UI and policy; validates state transitions; uses generic responses to avoid account enumeration; applies server-side rate limiting and audit events when a trusted backend is available.
2. **Identity provider (credential authority):** validates one-time recovery proof, updates the password hash, invalidates or rotates sessions, and enforces password rules. The browser must never write password hashes or recovery tokens to the application database.
3. **Email transport (delivery only):** sends the one-time recovery link. It must not decide account permissions or change credentials.
4. **Device biometrics/passkeys:** remain a separate local authenticator and are not a password-reset bypass.

## Zero-MAD rollout constraints

- Keep the existing Supabase Auth recovery flow as the safe fallback until a replacement is verified.
- Evaluate free SMTP/API tiers only after checking current quotas, sender/domain verification requirements, expiry rules, and account limits. A free tier is not the same as self-hosting and may change.
- Do not configure a provider without the owner's explicit sender identity and credentials. Never commit SMTP/API secrets to GitHub or frontend code; use provider secrets in the trusted backend.
- A truly self-operated mail service still needs a domain, DNS, reliable outbound mail infrastructure, and deliverability setup; it cannot honestly be promised as zero-cost or reliable on GitHub Pages alone.
- Do not store raw reset tokens. If Barkoul ever issues its own tokens, generate high-entropy single-use tokens, store only a cryptographic hash, bind them to the account and purpose, enforce short expiry and atomic single-use consumption, and invalidate existing sessions after successful reset.
- Never allow a reset based only on email address, browser storage, local cooldown, biometric success, or a client-supplied user ID.
- Never weaken recovery security to bypass provider rate limits. Use generic success responses and server-side throttling.

## Acceptance tests before changing production

- Existing valid recovery link opens the password form only after a verified recovery session exists.
- Invalid, expired, reused, or wrong-purpose token is rejected.
- Password update succeeds, old sessions are invalidated, and a fresh sign-in is required.
- Unknown and known email addresses receive indistinguishable public responses.
- Repeated requests are rate-limited server-side; local cooldown is only a UX aid.
- Mail delivery failure does not create a valid recovery token or reveal account existence.
- Secrets are absent from source, build output, browser bundles, and logs.
- No production Auth settings, database schema, DNS, or mail-provider settings change until a tested implementation and sender credentials are available.

## Current implementation gap

The current client-side recovery path is functional in code, but its delivery depends on the configured Supabase Auth email provider. The repository does not yet contain an independently operated email transport or server-side recovery controller. This document records the safe migration boundary; it does not claim that an independent recovery service has been deployed.


## Provider selection and verified blocker (2026-12-09)

- Supabase's built-in SMTP is limited to 2 emails/hour, can change without notice, only sends to pre-authorized team addresses, and is explicitly not intended for production. This explains the observed recovery-email throttling.
- Supabase custom SMTP is supported on the Free plan; it does not require upgrading Supabase.
- Brevo advertises a free SMTP/transactional-email plan, but its sender must be verified. Its own documentation says Gmail/Yahoo sender domains cannot be authenticated; free sender domains may be replaced with a Brevo sending domain and may fail sender authentication requirements.
- Brevo and Resend are therefore not a reliable production solution for Barkoul using only the current `contact.barkoul@gmail.com` sender and no owned sending domain.
- The project's target domain `barkoul.ma` is not registered/verified yet. Do not buy it, change DNS, or substitute another domain without explicit approval.
- Recommended path once an owned domain exists: verify a dedicated sender subdomain (for example `auth.<owned-domain>`) with a free SMTP provider, publish the exact SPF/DKIM/DMARC records supplied by that provider, then configure Supabase custom SMTP with secrets entered only in Supabase settings. Keep `contact.barkoul@gmail.com` as Reply-To/contact only, not the authenticated From identity.
- Until then, keep the existing Supabase Auth recovery implementation as fallback and clearly disclose its 2/hour built-in SMTP limit. Do not create a custom password-token system as a workaround; it would unnecessarily duplicate credential security and create a takeover risk.
