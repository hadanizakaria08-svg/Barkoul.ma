# Barkoul Decoy Images and White Warning Screen

## Purpose
Provide a defensive deception layer for the Barkoul security controller. Decoy assets must be synthetic, clearly segregated from real identity documents, and contain no personal or production data.

## Required behavior
1. Create a small set of synthetic decoy image files with unmistakable internal identifiers (for example, `decoy-driver-document-01`). Never copy or transform a real user's identity document into a decoy.
2. Store decoys in a dedicated private location/bucket with no public listing. Do not place decoys in the real driver-document bucket or expose their storage paths in client bundles.
3. Add server-controlled, unguessable decoy URLs or protected decoy records. A server-side request to a decoy resource emits a security event containing timestamp, decoy ID, request category, and coarse technical metadata permitted by the privacy policy. Never log passwords, access tokens, full document contents, or biometric data.
4. On a confirmed unauthorized decoy access, return a neutral white warning page:
   - Arabic: «تم رصد محاولة وصول غير مصرّح بها. تم تسجيل الحدث الأمني.»
   - English: “Unauthorized access attempt detected. This security event has been recorded.”
   The page must not claim that an attacker has been identified, traced, blocked, or reported unless the server actually performed that action.
5. Show the event in the admin Security Center only to the verified sole owner. Include event time, decoy identifier, and status; avoid displaying sensitive request headers or personal data.
6. Keep decoys inert: no executable payloads, macros, tracking pixels, drive-by downloads, or attempts to access the visitor's device. Do not automatically lock legitimate accounts based on a decoy hit alone.

## Trust boundaries
- A browser-only white screen is cosmetic and is not intrusion detection. Detection and event recording must happen at a trusted server/API or storage gateway before returning the response.
- Client-side code must never be the authority for deciding whether a request is malicious.
- Do not use localStorage as an alert log or rate limiter.
- Do not connect this feature to Supabase production storage, RLS policies, or account deletion until a reviewed server-side implementation and tests exist.
- Do not expose a decoy endpoint publicly until access logging and alert delivery are verified.

## Acceptance tests
- Opening a decoy through the protected test endpoint creates exactly one server-side event.
- Ordinary public pages and legitimate driver-document uploads are unaffected.
- The white warning response contains no user or account data.
- A normal user cannot read decoy events or enumerate decoy assets.
- The owner-only admin view can read events; non-owner requests receive a server-side denial.
- Repeated requests are rate-limited server-side without relying on browser state.
- No production user document or biometric data is copied, stored, or modified.

## Current implementation status
Specification only. No live decoy assets, endpoint, alert pipeline, or production behavior is enabled by this document. Those require a dedicated server-side implementation and validation.
