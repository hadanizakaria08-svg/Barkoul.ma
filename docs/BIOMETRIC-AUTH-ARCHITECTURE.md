# Barkoul.ma biometric authentication architecture

## Responsibility split

- **Barkoul Security Controller** is the single application entry point for passkey list, registration, authentication, and revocation. It enforces the browser/runtime and relying-party-origin policy before a passkey ceremony.
- **The device authenticator** (Android/iOS/browser platform authenticator) performs the fingerprint, face, or device-PIN check locally. Barkoul.ma must not collect or store biometric images, templates, or raw biometric data.
- **Supabase Auth** remains the identity authority: it stores passkey credential public-key material, verifies WebAuthn challenges/assertions, and issues the authenticated session. The controller does not replace this service or keep a second password/session database.
- **Application authorization** continues to resolve roles from the authenticated account and enforce access through backend/RLS controls. A UI route or local biometric success is never an authorization boundary.

## Legacy relying-party binding

The current code's Supabase client points to project `ajvpinnumhazuyziphwn`. The passkey ceremony is intentionally restricted to `https://hadanizakaria08-svg.github.io`, matching the previously configured WebAuthn relying-party origin. This is not evidence of a second or old database connection in the client code.

WebAuthn credentials are scoped to their relying-party ID. They cannot be transparently copied to `barkoul.ma`. Keep passkey ceremonies disabled on other origins until the final domain is owned, HTTPS/DNS are configured, and the Supabase WebAuthn RP ID/origin are deliberately updated. Users will then need to register a new passkey on that final origin. Do not delete existing credentials during migration.

## Latency and network boundaries

The fingerprint/face match is performed by the device. The application should not query profile tables during the local biometric prompt. WebAuthn still requires a server challenge/verification and a Supabase Auth session; application role lookup may follow successful authentication. Do not bypass those server checks to make the button appear faster.

## Safety and rollout

- This change centralizes passkey operations in the application security controller; it does not migrate or mutate production Supabase data.
- It does not enable passkeys on a new origin, change RP configuration, disable password login, or remove old credentials.
- Validate build, unit tests, browser/device support, and the final-domain WebAuthn configuration before enabling the feature.
- If passkey authentication fails, retain email/password login as the recovery path.
