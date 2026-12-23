# EducationOS Operational Readiness Report

**Branch:** `feat/owner-center-admission-lifecycle-analytics`  
**Base Commit:** `23e0db9ea3c2c29ce5f6feaeadc640f7c4ab5bbc` (`origin/main`)  
**Production DDL Executed:** **NO** (Zero-drift implementation reusing existing authoritative schema tables).

---

## 1. Schema & Migration Compatibility
- **No new database tables or destructive DDL added.** All new features persist cleanly in existing tables:
  - Provisional & final receipts → `admission_receipts` (`fee_category`: `PROVISIONAL_APPLICATION`, `APPLICATION_FEE`, `FINAL_ADMISSION_FEE`, `FINAL_ADMISSION`)
  - Manual payment submissions, gateway payment intents, refund review flags → `admission_applications.documents_metadata` (JSONB)
  - Private payment evidence → `uploaded_assets` (`is_public=False`) + `StorageService`
  - Webhook replay ledger → `billing_webhook_events` (`gateway="admission:<provider>"`)
  - Owner support profile, feedback tickets & triage history, tenant operational actions → `audit_logs`
  - Email delivery logs & important owner alerts → `notification_outbox`
- **Live Supabase Schema Drift Check (`backend/scripts/schema_drift.py`):** `0 issue(s).  Schema mile gache.` (read-only verification passed cleanly).
- **Alembic Head:** `c2d3e4f5a6b7` (single head; zero new migrations added on this branch).
- **Disposable Local PostgreSQL 18 Migration Replay Finding (Pre-existing P2 Defect):**
  - Initialized a fresh local PostgreSQL 18 cluster (`/tmp/eduos_pg18_replay`, port `55432`) with `authenticated` and `anon` roles, then ran `alembic upgrade head`.
  - First 5 migrations (`d771a4257381` → `a730523ae10e` → `b47fb5402710` → `ccc2ff1e7e5a` → `dbd17cdd99a1`) replayed cleanly.
  - Replay halted at **pre-existing historical migration** `backend/alembic/versions/1b75f5036285_add_communication.py` line 24: `psycopg2.errors.UndefinedObject: index "ix_attendance_events_class_id" does not exist` (unconditional `DROP INDEX ix_attendance_events_class_id` without `if_exists=True`).
  - Per non-negotiable rule #3 (*"Do not rewrite migration history"*), historical migration files were **not** modified on this branch. Clean-room empty-DB replay requires owner-approved remediation of that historical migration (or schema baseline squash) in a dedicated PR.
  - Temporary PG18 cluster was cleanly stopped and deleted after the test.

## 2. Required Environment Variables (Names Only — No Secret Values)
| Variable | Purpose | Status if Missing |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | Backend fails readiness probe |
| `SECRET_KEY` | JWT & signed token HMAC secret (≥ 32 chars) | Startup blocked |
| `PAYMENT_WEBHOOK_SECRET` | HMAC-SHA256 verification for admission & billing webhooks | Gateway webhook & intent creation fail closed (`503`); office/manual paths stay active |
| `PAYMENT_CHECKOUT_BASE_URL` | Base URL for live gateway checkout redirect | `online_gateway.available` reports `false`; office/manual paths stay active |
| `EMAIL_PROVIDER` | `resend`, `smtp`, or `mock` | Outbox logs safely without crashing |
| `RESEND_API_KEY` | Resend transactional API key | Required for live production email delivery |
| `RESEND_WEBHOOK_SECRET` | Svix signature verification for Resend delivery events | Webhook rejects unverified requests |
| `STORAGE_BACKEND` | `r2` (recommended for prod) or `local` | Local fallback used if unconfigured |
| `STORAGE_ENDPOINT_URL`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_BUCKET_NAME` | Cloudflare R2 / S3 credentials for persistent private evidence storage | Local disk fallback (ephemeral on Render!) |
| `APP_PUBLIC_URL` | Canonical EducationOS public URL for email links | Defaults to `https://www.educationosbd.com` |

## 3. Operational Verification Checklist
- **Background Jobs:** Email dispatch uses FastAPI `BackgroundTasks` backed by `NotificationOutbox` retry/backoff fields; `sweep_stalled_jobs` runs on startup for orphaned ingestion jobs.
- **Payment Reconciliation:** Duplicate transaction IDs rejected (`409`); webhook replays idempotent (`ALREADY_PROCESSED`); manual payments require explicit staff verification before final receipts issue; refund flagging logged with `risk_level="High"`.
- **Backup & Export:** Platform owner can export per-tenant aggregate summaries via `POST /api/v1/platform/owner/tenants/{tenant_id}/actions` (`export_summary_json` / `export_summary_csv`). Automated Supabase PITR/backups remain managed at infrastructure level.
- **Rollback Plan:** Because this branch introduces zero destructive DB migrations and strictly additive API fields, rollback consists of reverting the deployment/PR commit on Vercel/Render with zero database downgrade required.
- **Production Blockers Pending External Configuration:**
  1. Live payment gateway merchant credentials (`PAYMENT_WEBHOOK_SECRET`, `PAYMENT_CHECKOUT_BASE_URL`).
  2. Cloudflare R2 bucket credentials (`STORAGE_BACKEND=r2`) for persistent private payment evidence.
  3. Owner legal sign-off on `docs/LEGAL_COMMERCIAL_OWNER_APPROVAL_CHECKLIST.md`.
  4. Physical mobile device testing & live `kidsshinebd.com` production DNS/Vercel verification.
