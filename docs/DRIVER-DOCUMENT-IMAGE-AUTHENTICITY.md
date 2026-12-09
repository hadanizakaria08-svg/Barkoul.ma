# Driver Document Image Authenticity Screening

## Goal
Add a privacy-preserving, zero-cost-first screening workflow for driver identity/document images. The system may flag suspicious files for human review; it must never claim reliable AI-image detection or automatically reject a person based on a heuristic score.

## Processing pipeline
1. Receive uploads only through the existing authenticated upload flow. Enforce server-side file size, MIME allowlist, extension/content signature agreement, and image dimension limits. Reject malformed files and do not trust the browser-provided MIME type.
2. Keep newly uploaded files in a private quarantine/review state until checks complete. Preserve the original bytes for authorized review; do not rewrite or strip the only original copy.
3. Run deterministic, local checks where feasible:
   - file signature and decoder validation; reject polyglot or malformed payloads where detectable;
   - SHA-256 duplicate detection against prior submissions, without exposing cross-user matches;
   - metadata review (missing or inconsistent EXIF is only a weak signal; messaging apps commonly strip metadata);
   - image dimensions, unusual compression/encoding patterns, and signs of repeated resaving as weak signals;
   - OCR field extraction and consistency checks (name/date/ID fields against user-entered fields only where legally permitted);
   - visual tampering cues such as inconsistent fonts, edges, shadows, alignment, pasted regions, and mismatched portrait/background, presented as review hints rather than proof.
4. If a vetted open-source model can run within the existing hosting limits and without sending identity images to a third party, it may be evaluated later behind a feature flag. Do not add paid AI APIs, external image-upload services, or large runtime dependencies without explicit approval.
5. Produce one of three outcomes: `clear_no_obvious_issue`, `needs_human_review`, or `invalid_file`. Never label a file “AI-generated” as a fact based solely on an automated detector.
6. Show the owner/admin reviewer the status, reasons, timestamp, and a secure short-lived preview link. Only authorized reviewers can access the original document. Avoid exposing image URLs, OCR text, or detection details to other users.
7. A human reviewer makes the final approve/reject decision. Keep an audit record of reviewer, decision, timestamp, and reason. Provide an appeal/re-upload path for false positives.

## Privacy and security
- Identity documents are sensitive personal data. Minimize retention and access; follow applicable Moroccan data-protection requirements and the platform's published privacy policy.
- Never send identity images to public AI detectors, consumer chatbots, analytics, or external services.
- Never store face embeddings, biometric templates, or raw biometric data. This feature is document-image screening, not facial recognition or biometric identity verification.
- Do not infer or classify protected traits.
- Do not place real identity images in decoy assets. Decoy images must be synthetic and isolated.
- Do not expose detection results to the uploader in a way that reveals anti-fraud thresholds or helps bypass checks.

## Limitations
AI-image and document-forgery detectors can produce false positives and false negatives. Metadata absence, compression, blur, screenshots, and image edits do not prove fraud. No automated score can establish identity or authenticity by itself.

## Acceptance tests
- Valid ordinary phone photos remain uploadable even when metadata is absent.
- Invalid/malformed files are rejected server-side.
- Duplicate detection is privacy-safe and does not reveal another user's account or document.
- Suspicious cues result in `needs_human_review`, not automatic rejection.
- Only the verified owner/reviewer can open quarantined images and review results.
- Upload, review, approval, rejection, and appeal actions are audited without storing secrets.
- No third-party API, paid service, production storage change, or new sensitive data collection is introduced without explicit approval.

## Current status
Architecture specification only. No detector, OCR engine, quarantine pipeline, model, or production storage behavior is enabled by this document. Implementation requires separate code, security review, and tests.
