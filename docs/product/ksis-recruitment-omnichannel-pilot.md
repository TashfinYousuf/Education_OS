# Kids Shine Recruitment & Omnichannel Workspace Pilot

**Status:** Architecture and delivery contract  
**Pilot tenant:** Kids Shine International School (KSIS)  
**Product owner:** EducationOS  
**Scope:** Recruitment intake and review first; social publishing foundation second.

## 1. Product outcome

Provide a tenant-scoped recruitment workflow in which candidates can discover published vacancies, apply online, upload a CV, receive a confirmation, and later receive human-approved status/interview communications. Authorized school staff can review all applications in one workspace, filter them by vacancy and criteria, and use AI-generated evidence-based screening suggestions. Final hiring decisions remain human-only.

The longer-term Omnichannel Workspace should let authorized staff prepare content once, review channel-specific previews, approve, schedule and publish to connected channels. It must not promise universal real-time bidirectional synchronization: Facebook, Instagram, WhatsApp and website APIs expose different capabilities, permissions, content formats, webhook coverage and policy constraints. External posts should be ingested only where an official API/webhook supports it; otherwise show a clear unsupported/manual-import state.

## 2. Public routes

- `/careers` — published vacancies only.
- `/careers/[job-slug]` — vacancy detail, requirements, deadline and application CTA.
- `/careers/[job-slug]/apply` — structured application.
- `/careers/submit-cv` — general CV submission, optionally selecting a job family.
- `/careers/application-success` — confirmation using a non-guessable, short-lived reference; do not expose candidate PII.

Routes must use the existing tenant hostname/slug resolver. A candidate must never be able to select or override a tenant ID in the request body. The server resolves the tenant from a trusted, verified host mapping.

## 3. Recruitment data model (logical)

All records are tenant-scoped and use server-derived tenant/workspace context.

- `job_postings`: title, slug, department, employment_type, location, description, responsibilities, required_qualifications, preferred_qualifications, deadline, status (draft/published/closed/archived), published_at, created_by.
- `job_applications`: posting_id nullable for general CV, candidate name, email, phone, structured answers, consent_version, status, submitted_at, source/campaign metadata, dedupe fingerprint.
- `candidate_documents`: application_id, private object key, original filename, detected MIME, size, checksum, scan status, uploaded_at, retention state. Never store public object URLs.
- `application_events`: append-only status/action history, actor, timestamp, safe metadata and correlation ID.
- `screening_runs`: model/provider, prompt/rubric version, criteria snapshot, structured result, evidence references, confidence/limitations, created_at.
- `interview_events`: application, schedule, timezone, mode/location, interviewer, status.
- `notification_outbox`: channel, template, recipient reference, delivery state, retry count, idempotency key, provider message ID.

Additive Alembic migrations only. Inspect existing schema and naming conventions before implementation; do not create duplicate generic tables if equivalent models already exist.

## 4. Candidate intake and document security

- Validate server-side file extension, MIME signature, size and PDF/DOC/DOCX policy; reject archives, executables and unsupported types.
- Upload to private tenant-scoped object storage using short-lived signed upload/download URLs. The browser never receives storage credentials.
- Quarantine uploads until malware scanning succeeds. Prevent preview/download while pending or rejected.
- Generate cryptographic checksum; preserve original file and record processing status.
- Protect against path traversal, spoofed MIME, decompression bombs, oversized files, malicious PDFs and stored XSS in extracted text.
- Rate-limit public submission, add abuse controls, bot protection and idempotency; do not leak whether an email/phone already exists.
- Encrypt sensitive data in transit and at rest. Restrict staff access by role and tenant; log every CV view/download/export.
- Obtain explicit candidate consent and publish a privacy/retention notice. Define deletion/retention periods and candidate data export; no indefinite CV retention by default.
- Avoid putting CV contents, phone numbers or email addresses into application logs or third-party model prompts unless strictly required and covered by policy.

## 5. Admin workflow

1. Authorized HR/school admin creates and previews a draft vacancy.
2. Publish action records actor and revision; only published vacancies appear publicly.
3. Candidate submits structured form and CV; API validates and stores the application.
4. Candidate receives a neutral receipt/acknowledgement, not a promise of selection.
5. Admin list supports vacancy, date, status, qualification and review filters; pagination and server-side sorting.
6. Admin opens candidate profile, CV preview/download and event timeline.
7. AI screening can be run against a versioned, job-specific rubric.
8. Admin can accept/reject AI suggestions, edit status, shortlist and schedule interviews.
9. Interview/status communication is sent only after an authorized human action.
10. Every status transition and outbound notification is auditable.

## 6. AI screening governance

AI is advisory only. It must not auto-reject, auto-shortlist, send hiring decisions, or infer protected/sensitive traits. Do not rank using age, gender, religion, ethnicity, disability, marital status, photo, name-origin, or other protected attributes. Prefer job-relevant, explicitly stated evidence such as required qualification, relevant experience, role-specific skills, certifications and completeness of required documents.

Output should include:
- criterion-by-criterion match (met / partial / not evidenced);
- exact CV/application evidence snippets and page/section references;
- missing evidence and questions for human review;
- rubric version, model/provider, timestamp and confidence/limitations;
- a clear disclaimer that score is not a probability of job performance.

Do not show a single opaque score as the sole basis of ordering. If a summary score is used, show its rubric weights and allow administrators to sort by transparent criterion values. Keep the original human review order and log changes. Evaluate for false negatives, language bias (Bangla/English), OCR errors and document-format differences using a representative, consented test set before production use.

## 7. Suggested API boundaries

Use existing API version and router conventions after code inspection. Proposed operations:

- `GET /api/v1/school/careers/jobs`
- `GET /api/v1/school/careers/jobs/{slug}`
- `POST /api/v1/school/careers/applications`
- `POST /api/v1/school/careers/applications/{id}/documents/upload-url`
- `POST /api/v1/school/careers/applications/{id}/documents/complete`
- `GET /api/v1/school/admin/recruitment/applications`
- `GET /api/v1/school/admin/recruitment/applications/{id}`
- `POST /api/v1/school/admin/recruitment/applications/{id}/screen`
- `PATCH /api/v1/school/admin/recruitment/applications/{id}/status`
- `POST /api/v1/school/admin/recruitment/applications/{id}/interviews`
- `POST /api/v1/school/admin/recruitment/applications/{id}/notify`

These are design targets, not claims that routes already exist. Reconcile with current API conventions before coding.

## 8. Notifications and human handoff

Use a transactional outbox so DB state changes and notification requests cannot silently diverge. Workers process WhatsApp, email and (where permitted) SMS with retries, provider idempotency and delivery receipts. Do not send bulk unsolicited WhatsApp messages. Respect the WhatsApp customer-service window and approved templates outside it. Store provider message IDs and safe delivery metadata. Candidate can request human contact; staff can pause automation per conversation/application.

## 9. Omnichannel publishing architecture (later phase)

Build a canonical content item with tenant, content type, media, locale, publication window, approval state and revision. Each connected channel has an adapter, capability matrix, token/permission health, channel-specific payload and publication result. Flow:

**Draft once → validate per channel → preview → human approval → schedule/outbox → publish adapters → reconcile statuses → audit.**

Website CMS is the canonical source only for content explicitly authored there. External Facebook/Instagram content is not automatically authoritative for the website. Inbound sync requires official API access, webhook coverage, mapping rules, conflict resolution and explicit opt-in. Never mirror DMs or private messages into public website content. Avoid infinite loops with origin IDs, content fingerprints and event idempotency.

## 10. Delivery phases and release gates

### Phase 0 — repository and schema audit
Inspect current Next.js route structure, tenant website resolver, auth/RBAC, Alembic history, storage service/R2 state, notification infrastructure, existing admission lead tables, and test conventions. Confirm current production migration and branch base. No production changes.

### Phase 1 — recruitment MVP
Public vacancy pages, application form, private CV upload, tenant-safe persistence, admin application list/detail, audit events and email acknowledgement. Synthetic-data tests, tenant isolation, abuse/file security and accessibility tests.

### Phase 2 — workflow and communications
Shortlist/status/interview actions, outbox workers, WhatsApp/email/SMS adapters where credentials and policy approval exist, delivery tracking and human handoff.

### Phase 3 — AI-assisted screening
Versioned rubric, evidence-grounded structured output, Bangla/English tests, bias evaluation, reviewer controls and audit trail. Feature-flagged; human-only final decisions.

### Phase 4 — omnichannel publishing pilot
Connect KSIS Facebook Page and Instagram professional account through official Meta APIs, after business assets, permissions, App Review and token setup. Start website-to-social publishing with previews and approval; only add inbound sync for supported content types. WhatsApp/Messenger remain messaging channels, not interchangeable public publishing destinations.

## 11. Required tests

- Cross-tenant read/write isolation and host-header spoofing.
- Candidate cannot enumerate application IDs or retrieve another candidate's CV.
- Expired/replayed upload URL, malicious MIME, oversized file and malware quarantine.
- Duplicate/retried form submission and webhook/outbox idempotency.
- Published/draft/closed vacancy visibility and deadline timezone handling.
- Role checks for HR/admin/reviewer and audit event completeness.
- AI prompt injection in CV text, evidence citation integrity, unsupported claims, Bangla/English parity and protected-attribute exclusion.
- Notification retry, provider outage, template-window and opt-out handling.
- Social publishing permission failure, token expiry, partial channel success, duplicate prevention and revision conflicts.

## 12. Operational constraints

- No secrets in Git, issue comments, logs or frontend environment variables.
- No direct production DB DDL, object migration/deletion, DNS changes, paid plan upgrades or production social publishing without verified preconditions and explicit approval.
- Use a feature flag and tenant allowlist for KSIS pilot.
- Deploy via a reviewed PR and staging/smoke checks. Do not push directly to main.
- Report separately: implemented, tests passed, deployed, and production-verified.
