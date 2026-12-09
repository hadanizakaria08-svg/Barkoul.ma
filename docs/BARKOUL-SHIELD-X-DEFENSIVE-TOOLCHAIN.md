# Barkoul Shield X — Defensive Security Toolchain

## Purpose and operating constraints
Unify the previously requested Barkoul security concepts in one owner-visible security architecture. This is a software-first, zero-MAD design. No physical laser, UV/IR emitter, optical-fiber sensor, RF receiver, or hardware installation is implied. Optical and electromagnetic concepts are implemented as safe software telemetry and simulation unless suitable hardware is separately acquired and explicitly approved.

## Named modules
- **Barkoul Radar** — central event dashboard correlating authentication, API, storage, database-policy, and deployment security events.
- **Barkoul IR** — behavioral anomaly sensor: unusual login patterns, session changes, request rates, and access sequences. “Infrared” is a metaphor for detecting hidden patterns, not a physical IR detector.
- **Barkoul UV** — integrity and document-inspection sensor: suspicious file structure, unexpected content changes, metadata anomalies, and document-image review hints. “Ultraviolet” is a metaphor, not a UV camera or proof of forgery.
- **Barkoul RF** — network/request telemetry: request origin category, rate, protocol errors, suspicious endpoint probing, and traffic anomalies. “RF” is a software sensor name, not radio-frequency interception.
- **Barkoul AI** — optional local anomaly-assistance layer. It must be disabled by default until a suitable model can run within existing free hosting limits. No identity images or secrets may be sent to external AI services.
- **Barkoul Spectrum Shield X** — policy orchestrator coordinating the above sensors, alert severity, safe containment recommendations, evidence integrity, and recovery. The seven visible spectrum colors may be used as dashboard severity/status visualization only; colors do not provide physical protection.
- **Barkoul Phantom / Phantom Room** — isolated honeypot with synthetic accounts, synthetic records, and decoy documents. No production credentials, real identity images, or real customer data may be copied into it.
- **Phantom Flash** — safe white warning page/visual flash shown only in the browser session that requests a protected decoy URL. It records no claim that the visitor's device is controlled, disabled, traced, or compromised. Avoid rapid strobing; use a steady white screen or one gentle fade to reduce photosensitivity risk.
- **Wolf** — perimeter/API request screening and abuse throttling at a trusted server or edge layer.
- **Snake** — session and account protection: revocation, re-authentication, suspicious-session review, and least privilege.
- **Chameleon** — adaptive defensive rules and decoy rotation, with versioned configuration and rollback; never silently alter production authorization.
- **Farbas** — anomaly correlation and alert prioritization module. It must expose explainable event reasons and not make irreversible decisions autonomously.
- **Laser Chamber** — isolated test/simulation environment for attack replay, file validation, and security regression tests. No real laser hardware is required or implied.
- **Cyber Cage** — server-side quarantine boundary for suspicious sessions/files. Quarantine must be reversible, owner-authorized where disruptive, and must not lock out legitimate users solely on a heuristic.
- **Evidence Chain** — append-only event sequence with SHA-256 chaining, timestamps, event IDs, and restricted owner access. A hash chain helps reveal later changes but does not itself prove that an event is true.
- **Recovery System** — tested backups, restore drills, deployment rollback, credential/session revocation, and post-incident review.

## The seven-spectrum visualization
The dashboard may represent seven spectrum bands/colors as seven logical monitoring lanes. Each lane maps to a software signal category (identity, network, application, files, database, deception, recovery). Do not claim that visible light, UV, IR, lasers, or fiber optics can detect remote cyber attackers without dedicated physical instrumentation and a validated measurement path.

## Three required protection sensors
1. **External attack sensor:** edge/API abuse signals, rate anomalies, endpoint probing, malformed requests, and DDoS indicators where provider telemetry is available.
2. **Account takeover sensor:** repeated failures, unusual session/device changes, role escalation attempts, passkey/auth errors, and suspicious recovery flows.
3. **Database/data-theft sensor:** denied/abnormal reads, unexpected export patterns, RLS/auth failures, storage access anomalies, schema/policy drift, and audit-log integrity checks.

## Layered defensive methods
1. Perimeter: restrictive headers/CSP, origin checks, server-side request limits, and provider WAF only when actually available and configured.
2. Identity: Supabase Auth remains the identity source of truth; least privilege, server-side authorization, secure recovery, session revocation, and WebAuthn/passkeys with correct RP ID/origin.
3. Application: input validation, output encoding, CSRF protections where applicable, dependency/source scanning, secure error handling, and abuse throttling.
4. Data: RLS tests, private storage, minimum grants, signed short-lived document URLs, encryption in transit, and audited privileged actions.
5. Deception: isolated synthetic honeypot and decoy-image access events.
6. Response: alert, preserve evidence, contain only through tested server-side controls, and recover from known-good backups.
7. Verification: authorized security tests in the Laser Chamber, regression tests, and documented rollback.

## Document image authenticity workflow
Use the separate `DRIVER-DOCUMENT-IMAGE-AUTHENTICITY.md` policy. File validation, duplicate checks, OCR consistency, and visual tampering hints are weak signals. Output only clear/no obvious issue, needs human review, or invalid file. Do not label a document AI-generated as fact and do not auto-reject a driver based only on a detector.

## Decoy and Phantom Flash workflow
Use the separate `SECURITY-DECOY-IMAGES-WHITE-WARNING.md` policy. Decoy requests must be detected and logged server-side before a neutral white warning page is returned. A browser-only flash is not an intrusion sensor. Decoys are synthetic and isolated from real driver-document storage.

## Deployment order
Phase 0 — read-only dashboard and architecture visibility.
Phase 1 — tests and event schema in a non-production environment.
Phase 2 — server-side telemetry for external attacks, account anomalies, and database/storage access.
Phase 3 — isolated Phantom Room and decoy endpoint with verified owner-only alerts.
Phase 4 — document screening pipeline and manual-review UI.
Phase 5 — Cyber Cage containment and recovery drills, enabled only after false-positive testing and rollback validation.
Phase 6 — optional local AI model/hardware exploration only if compatible with zero budget and explicit approval.

## Current status and honest limits
This document is an architecture/specification, not an enabled security product. The names above do not imply that sensors, WAF, DDoS mitigation, optical hardware, AI models, honeypots, quarantine, alert delivery, or automated recovery are currently active. Each implementation must be separately committed, tested, reviewed, and reported as active only after verification. No production database, DNS, Supabase settings, user documents, or secrets are changed by this specification.
