# Security, Privacy, Data Governance & Crawler Isolation Audit

**Branch:** `feat/owner-center-admission-lifecycle-analytics`  
**Audit Scope:** Backend FastAPI APIs, PostgreSQL RLS, private object storage, admission lifecycle, platform owner console, analytics, AI/RAG boundaries, and public crawler access.

---

## 1. Multi-Tenant Isolation & PostgreSQL RLS
- **Verified Pattern:** Tenant-scoped ORM sessions execute `SET LOCAL app.current_tenant_id` and `SET LOCAL ROLE authenticated` inside PostgreSQL (`backend/app/api/deps.py`, `backend/app/api/endpoints/website.py`).
- **API Enforcement:** Protected endpoints resolve `tenant_id` from verified JWT claims (`get_current_user_claims`). Cross-tenant `X-Tenant-ID` headers are rejected with HTTP `403` for all non-`superadmin` roles.
- **Public Admission Resolution:** Public admission endpoints (`/api/v1/public/site/admissions/*`) resolve the tenant exclusively from the verified `Origin` / `Host` hostname (`resolve_public_site_tenant`). Client-supplied `tenant_id` fields are ignored/rejected.
- **Webhook Tenant Binding:** `POST /api/v1/public/site/admissions/webhook/{gateway}` looks up the tenant from the server-stored `payment_reference` inside `AdmissionApplication.documents_metadata` rather than trusting any tenant ID in the callback JSON.

## 2. RBAC & Object-Level Authorization
- **Platform Owner Control Center (`/api/v1/platform/owner/*` and `/api/v1/analytics/platform/overview`):** Strictly gated by `require_roles(["superadmin"])` on the backend. The frontend (`/dashboard/platform`) also treats any HTTP `401`/`403` server response as Access Denied rather than relying on `localStorage`.
- **Admission Financial Verification & Enrollment:** Verification, rejection, refund flagging, and enrollment endpoints enforce role checks (`admin`, `superadmin`, `finance_officer`, `accountant`) and filter every query (`AdmissionApplication`, `AdmissionReceipt`, `Invoice`, `AdmissionSession`) by `tenant_id`.
- **Fixed Defect:** `enroll_admitted_student` previously queried `Invoice.id == app.invoice_id` without `Invoice.tenant_id == tid` and swallowed IAM provisioning exceptions with `except Exception: pass`. Both are now fixed with explicit `tenant_id` scoping, nested savepoint isolation, and structured logging.

## 3. Private File Storage & Minor Data Access
- **Manual Payment Evidence (`POST /api/v1/public/site/admissions/manual-payment/evidence`):**
  - Enforces allowed MIME/extensions (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`) plus `StorageService` magic-byte checks and `5 MB` cap.
  - Always stored with `is_public=False` under `tenant/{tenant_id}/admissions/{asset_id}/{safe_filename}`.
  - Referenced asset IDs are validated against `UploadedAsset.tenant_id == tid` AND `UploadedAsset.is_public == False`.
- **Student/Minor Data Protection:**
  - Public tracking (`GET /api/v1/public/site/admissions/track`) requires BOTH `application_number` AND matching last 4 digits (`phone_last4`) and returns only non-sensitive status fields (no phone, address, DOB, parent names, or internal notes).
  - Platform-owner admission activity (`/api/v1/platform/owner/admissions`) returns strictly aggregate counts per tenant with `pii_exposed: False`.

## 4. Rate Limiting, Webhook Security & Audit Logging
- **Rate Limiting:** Public admission apply, manual payment submission, evidence upload, payment intent creation, and public feedback intake enforce `check_inquiry_rate_limit(client_ip)`.
- **Signed Webhook & Replay Protection:**
  - Missing `PAYMENT_WEBHOOK_SECRET` returns HTTP `503` (fail closed).
  - Invalid/missing `X-Signature` (HMAC-SHA256) returns HTTP `401`.
  - Currency mismatch (non-`BDT`) or `Decimal` amount mismatch returns HTTP `409`.
  - Duplicate `event_id` is rejected idempotently via `billing_webhook_events`.
- **Audit Logging:** Application submission, manual payment submission, payment verification, payment rejection, refund flagging, official enrollment, support config changes, feedback intake/triage, and owner tenant actions all write structured `AuditLog` records.
- **Secret Redaction:** `redact_sensitive_text` scrubs `token=` / `otp=` / verification codes before logging or returning notification metadata.

## 5. AI/RAG Retrieval Boundaries
- Existing curriculum RAG retrieval remains tenant-scoped. No public unauthenticated endpoint exposes RAG chunks, embeddings, uploaded curriculum documents, or internal prompts.
- Predictive analytics in `GET /api/v1/analytics/overview` has been explicitly disabled (`predictive_enabled: False`) to prevent simulated insights from masquerading as verified AI predictions.

## 6. Public Crawler Access Control
- Public crawlers (`Googlebot`, social scrapers) only receive intentionally public institutional website data, SEO metadata, and `/api/v1/platform/public/support-profile`.
- Private student records, receipts, payment evidence, lead CRM data, internal analytics, financial ledgers, and admin dashboards are protected by **actual backend authentication, RBAC, tenant scoping, and private storage flags** — never by `robots.txt` alone.
- **Remaining Hardening Note:** Ensure Cloudflare R2 credentials (`STORAGE_BACKEND=r2`) are configured in production so local ephemeral disk is not used for private payment evidence on Render.
