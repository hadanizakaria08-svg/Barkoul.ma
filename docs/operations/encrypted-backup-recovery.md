# Barkoul.ma — encrypted backup and recovery

## Intended operation
- A daily GitHub Actions run creates a PostgreSQL logical dump using the read-only backup connection supplied by the repository owner.
- The dump is encrypted locally with age before it leaves the runner.
- The encrypted package, checksum, and UTC creation time are copied to a dated Google Drive folder.
- The workflow verifies the remote copy after upload.
- A second, short-lived encrypted GitHub Actions artifact is retained for 7 days. It is a convenience recovery copy, **not** a substitute for the independent Drive copy.
- Each run writes to a new timestamped folder. It never overwrites or deletes prior dated backups.

## Required free-tier setup (owner action)
Create these GitHub Actions repository secrets; never commit their values:
1. `SUPABASE_DB_URL`: a PostgreSQL connection URI for the active Supabase project. Use the direct or session-pooler connection details from Supabase and a dedicated least-privilege backup role where supported. Do not use a service-role API key.
2. `AGE_RECIPIENT`: the public age recipient string. Keep the matching private identity offline in a safe place; without it backups cannot be decrypted.
3. `RCLONE_CONFIG_B64`: base64-encoded rclone configuration for a Google Drive remote named `gdrive`, authorized to write only to the intended backup account/folder where practical.

Google Drive's free storage quota is shared with the account and may fill. Check quota and retention manually; this workflow deliberately does not delete old backups.

## Important limitations
- The workflow does not run successfully until all three secrets are configured and the Drive remote is authorized.
- GitHub Actions artifacts are temporary and are not an independent off-site backup.
- A PostgreSQL logical dump does not automatically include Supabase Storage object bytes, Auth provider settings, Edge Function secrets, DNS, or GitHub repository secrets. Those require separate documented exports and secure handling.
- Do not put private keys, database passwords, service-role keys, or raw dumps in Git, logs, issues, or pull-request comments.
- Before production use, confirm that the database connection can read all required schemas and that the dump is consistent.
- Test restore into a separate disposable project/database first. Never restore over production as a test.
- Keep at least three dated generations where quota allows; do not prune until a newer backup has passed checksum and restore tests.

## Recovery verification checklist
1. Download a dated encrypted folder from Drive.
2. Verify `SHA256SUMS`.
3. Decrypt using the offline age identity.
4. Restore into a disposable PostgreSQL database.
5. Verify expected tables, row counts, constraints, and representative records.
6. Record the test date, backup timestamp, and result without recording secrets.

## Cost and safety
The workflow uses GitHub Actions and the user's existing Google Drive free quota; no paid plan or production database mutation is requested. Free quotas and provider limits apply. No backup is considered active until a scheduled/manual run succeeds and a restore test passes.
