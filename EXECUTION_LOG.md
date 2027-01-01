# EducationOS — KSIS Recruitment & Omnichannel v2 Execution Log

**Branch:** `feat/ksis-recruitment-omnichannel-v2`  
**Base Commit (`origin/main`):** `9c21e3b5031c4da4bc4968d8d9ab8f3f5d44d5a4`  
**Reference Pilot Spec:** `origin/feat/ksis-recruitment-omnichannel-pilot` (`1d8cc03`, `docs/product/ksis-recruitment-omnichannel-pilot.md`)  
**Alembic Revision Added:** `d3e4f5a6b7c8` (linear child of `c2d3e4f5a6b7`, single head verified)

---

## 1. Implementation Summary

### Backend
- **Models (`backend/app/models/recruitment.py`, exported in `backend/app/models/__init__.py`):**
  - `JobPosting` (`job_postings`) — tenant-scoped vacancies (`draft`, `published`, `closed`, `archived`), unique `(tenant_id, slug)`, configurable `screening_criteria`.
  - `JobApplication` (`job_applications`) — vacancy & general CV applications, non-guessable `public_reference`, single-application `upload_token_hash`, `idempotency_key`, `dedupe_fingerprint`, consent version, retention expiry, anonymization flag.
  - `CandidateDocument` (`candidate_documents`) — private storage ledger (`uploaded_asset_id`, `storage_key`, `sha256_checksum`, fail-closed `scan_status='pending_scan'`, `retention_state`). Never stores public URLs.
  - `ApplicationEvent` (`application_events`) — append-only workflow & audit timeline.
  - `ScreeningRun` (`screening_runs`) — advisory-only AI screening ledger with rubric/prompt/model versioning, evidence/missing evidence, confidence, limitations, `prompt_injection_detected`.
  - `InterviewEvent` (`interview_events`) — interview scheduling (`Asia/Dhaka` default).
  - `OmnichannelDraft` (`omnichannel_drafts`) — canonical content drafts, per-channel previews, human approval state, honest per-channel publish results.
- **Migration (`backend/alembic/versions/d3e4f5a6b7c8_recruitment_and_omnichannel_workspace.py`):**
  - Strictly additive migration creating all 7 tables, composite indexes, unique constraints, and native PostgreSQL `ENABLE/FORCE ROW LEVEL SECURITY` policies (`tenant_isolation_<table>` for role `authenticated`).
  - Verified single Alembic head (`d3e4f5a6b7c8`), offline PostgreSQL upgrade SQL, and offline PostgreSQL downgrade SQL (`d3e4f5a6b7c8:c2d3e4f5a6b7`).
- **RBAC (`backend/app/core/rbac.py`):**
  - Added `recruitment.read`, `recruitment.manage`, `recruitment.export`, `omnichannel.read`, `omnichannel.manage`, `omnichannel.approve`.
  - Granted full access to `superadmin` and `admin`; read/drafting only to `content_manager`; read-only to `auditor`; strictly denied to `student`, `guardian`, `teacher`, `finance_officer`, `accountant`.
- **Domain & Security Service (`backend/app/services/recruitment_service.py`):**
  - Strict status transition state machine (`ALLOWED_STATUS_TRANSITIONS`).
  - Private CV upload validation (`.pdf`, `.doc`, `.docx` allowlist, magic bytes, DOCX zip-bomb guard, active PDF JavaScript/Launch rejection, path-traversal guard, 5MB limit, SHA-256 checksum, fail-closed `pending_scan` quarantine blocking download with HTTP 423 until cleared `clean`).
  - Advisory AI screening with untrusted `<untrusted_candidate_cv>` delimiting, prompt-injection detection & confidence capping, protected-attribute exclusion, schema validation, human-only final decisions, and fail-closed `status='unavailable'` when `RECRUITMENT_AI_ENABLED` / approved provider key is absent.
  - Idempotent transactional `NotificationOutbox` integration with `automation_paused` enforcement.
  - Honest omnichannel channel status matrix (`website` vs `facebook_page`, `instagram`, `messenger`, `whatsapp_business` reporting `not_configured` without verified Meta credentials).
- **Routers (`backend/app/api/endpoints/recruitment.py`, mounted in `backend/app/main.py`):**
  - `/api/v1/public/careers` — resolves tenant strictly via `_require_resolved_public_site`, rejects client-supplied `tenant_id` (`extra="forbid"`), rate-limited, idempotent, zero-PII confirmation endpoint.
  - `/api/v1/recruitment/admin` — RBAC-protected tenant workspace, audited CSV export with formula-injection protection, audited CV download, retention/erasure endpoint.
  - `/api/v1/omnichannel/admin` — channel capability matrix, drafts, approval workflow, honest publish execution.

### Frontend
- **Tenant Domain Routing (`frontend/lib/tenant-domain.ts`, `frontend/proxy.ts`, `frontend/lib/school-metadata.ts`):**
  - Added `isPublicSchoolPath()` supporting `/careers`, `/careers/submit-cv`, `/careers/application-success`, `/careers/[job-slug]`, and `/careers/[job-slug]/apply` on verified school domains while strictly blocking traversal and platform routes (`/pricing`, `/dashboard`, `/login`).
- **Public Careers Pages (`frontend/app/school/[slug]/careers/...`, `frontend/components/school-site/SchoolCareersViews.tsx`):**
  - Bilingual (EN/BN) vacancies list, vacancy detail, structured vacancy/general CV application with private CV upload & explicit consent, and zero-PII confirmation page.
- **Admin Workspaces (`frontend/app/dashboard/recruitment/page.tsx`, `frontend/app/dashboard/omnichannel/page.tsx`, `frontend/app/dashboard/layout.tsx`):**
  - Recruitment KPI overview, job CRUD/publish/close/archive, applications filter/detail, state-machine status transitions, quarantine-gated CV download, advisory AI screening panel, interview scheduler, outbox notifications, audited CSV export, retention erasure.
  - Omnichannel channel status matrix showing honest `Not configured / Connect account required` badges for unconfigured Meta channels, canonical draft composer, approval workflow, and publish status breakdown.

---

## 2. Verification Evidence (Executed Locally on This Branch)
- `./venv/bin/python backend/scripts/openapi_contract.py --update && ./venv/bin/python backend/scripts/openapi_contract.py` → **Purely additive update accepted; `OK: OpenAPI contract matches recorded specification (no diff).`**
- `SKIP_DB=1 SKIP_FRONTEND=1 bash backend/scripts/check.sh` → **`ALL OK`** (syntax, ruff, `import app.main`)
- `bash scripts/check_hardcoded_tenant.sh` → **`OK: no hardcoded tenant branding`**
- `cd backend && ../venv/bin/pytest -q tests/test_recruitment_and_omnichannel_security.py tests/test_stage02_migrations.py` → **`14 passed, 0 failed`**
- `cd backend && ../venv/bin/pytest -q tests/test_institutional_website_and_sync.py tests/test_stage01_startup.py` → **`14 passed, 0 failed`**
- `alembic downgrade d3e4f5a6b7c8:c2d3e4f5a6b7 --sql` → **Clean reversible PostgreSQL DDL (Exit 0)**
- `cd frontend && npx tsc --noEmit` → **Exit 0 (clean)**
- `cd frontend && npm run test` → **`160 pass, 0 fail (41 suites)`**
- `cd frontend && npm run build` → **Compiled successfully (`66/66` static pages)**

---

## 3. Release Status & Production Blockers (Do Not Auto-Execute Without Owner Approval)
- **IMPLEMENTED & TESTED:** All code, migration, OpenAPI contract, and automated tests on branch `feat/ksis-recruitment-omnichannel-v2`.
- **NOT DEPLOYED / NOT LIVE-VERIFIED:**
  1. **Production Database Migration (`d3e4f5a6b7c8`):** NOT applied to live Supabase PostgreSQL per safety policy. Requires verified backup + owner approval to execute `alembic upgrade head` against production DB (until then, `schema_drift.py` against live DB will flag the 7 new unmigrated tables).
  2. **External Meta / WhatsApp Credentials:** `META_PAGE_ACCESS_TOKEN`, `META_FACEBOOK_PAGE_ID`, `META_INSTAGRAM_ACCOUNT_ID`, `WHATSAPP_BUSINESS_TOKEN`, and `WHATSAPP_PHONE_NUMBER_ID` are not configured; Omnichannel UI honestly reports `not_configured`.
  3. **Advisory AI Screening Policy:** `RECRUITMENT_AI_ENABLED` defaults to `false` (fail-closed `unavailable`) until explicitly enabled per tenant policy.
  4. **Real Browser E2E UAT:** Not executed against live deployed endpoints on this feature branch.
