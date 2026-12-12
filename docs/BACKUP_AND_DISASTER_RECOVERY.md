# Backup, Data Recovery & Continuity Plan

**Applies to:** Supabase PostgreSQL, Cloudflare R2 Object Storage, Vercel Frontend, Render Backend, DNS/Domain Bindings

---

## 1. Recovery Objectives & Backup Inventory

1. **Database (Supabase PostgreSQL):**
   - Managed PostgreSQL on Supabase pooler (`alembic` head `c2d3e4f5a6b7`).
   - Verified zero schema drift via `backend/scripts/schema_drift.py`.
   - **Rule:** Never execute `alembic downgrade` or destructive DDL (`DROP TABLE` / `DROP COLUMN`) against live production databases. Schema evolution must remain backward-compatible and additive, preceded by a verified point-in-time snapshot or logical `pg_dump` backup.
   - *(Note: On developer workstations without local `pg_dump`/`supabase` CLI installed, live DDL operations are intentionally gated until verified backup snapshots are confirmed in Supabase Dashboard.)*
2. **Object Storage (Cloudflare R2 & Local Migration):**
   - Uploaded assets store SHA-256 integrity hashes (`UploadedAsset.sha256_checksum`).
   - Soft-deletion (`deleted_at` timestamp in `metadata_payload`) retains asset blobs and recovers accidentally deleted media via `POST /api/v1/website/admin/media/{id}/restore`.
   - Local-to-R2 migration (`backend/scripts/migrate_local_to_r2.py`) runs in non-destructive `--dry-run` mode by default, verifies remote R2 `HEAD` existence prior to updating provider metadata, and retains local copies unless `--remove-local` is explicitly approved.
3. **Website Content & Revisions:**
   - Every CMS publish creates an immutable `WebsiteContentRevision` row. Point-in-time content regressions roll back in one click without database restore.
4. **Domain Ownership & Subdomain Continuity:**
   - Every institution keeps a permanent `<slug>.educationosbd.com` address independent of custom domain lifecycle transitions or safe domain release (`POST /api/v1/domains/{id}/release`).

---

## 2. Export & Offboarding Continuity

- Full JSON tenant export (`GET /api/v1/tenants/{id}/export?scope=all|website`) extracts institutional profiles, domains, CMS configs, revisions, notices, events, gallery manifests, fee/exam tables, leads, and uploaded asset manifests before offboarding or permanent deletion.
- Archival (`ARCHIVED`) and offboarding (`OFFBOARDING`) deactivate public access non-destructively while retaining data across the grace window (default 90 days) with single-action restoration (`POST /api/v1/tenants/{id}/restore`).
