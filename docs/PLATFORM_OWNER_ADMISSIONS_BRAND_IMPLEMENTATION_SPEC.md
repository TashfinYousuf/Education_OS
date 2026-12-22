# Platform Owner Control Center, Admission Lifecycle & Brand System
Status: APPROVED PRODUCT REQUIREMENTS / IMPLEMENTATION PLAN
Date: 2026-12-22
Owner decisions recorded:
- Admission application submission creates a provisional primary-admission application and receipt immediately.
- Guardian may complete admission by (a) bringing the provisional receipt to the school office, (b) paying online through an enabled live gateway, or (c) submitting manual payment details for tenant-admin verification.
- Online gateway success must be verified server-to-server/webhook before final enrollment.
- Manual payment is never auto-approved; tenant admin approval is mandatory.
- Final admission approval must atomically create/update the student and guardian records within the resolved tenant.
- Platform support primary email: admin@educationosbd.com.
- Platform support phone: +8801705587837.
- Platform support address: configurable in Platform Owner Control Center; do not hardcode an unverified postal address.
- Selected user-provided EducationOS logo image is the master brand artwork.

## 1. Admission lifecycle — canonical state machine
Application submission:
- Validate public origin -> tenant mapping server-side; never trust submitted tenant_id.
- Validate OPEN session, dates, class eligibility, capacity and required guardian consent.
- Create application with tenant-scoped public reference, immutable submitted snapshot and idempotency key.
- Initial state: APPLICATION_RECEIVED / PRIMARY_ADMISSION_PENDING (not enrolled).
- Generate a provisional primary-admission receipt with explicit wording: "Application received — admission pending payment/office verification". This receipt is not proof of completed enrollment.
- Send acknowledgement with application reference and next steps, subject to consent and delivery availability.

Payment choices:
A. Office payment: receipt contains school address/contact and reference; status remains PRIMARY_ADMISSION_PENDING until authorized tenant admin confirms office payment and admission.
B. Live gateway: show only gateways enabled and health-checked for the tenant. Create server-side payment intent using server-calculated amount/currency. Verify signed webhook and gateway transaction server-to-server. Browser redirect alone never marks paid.
C. Manual payment: guardian submits channel, sender number, amount, transaction ID, paid-at timestamp and optional image evidence. Store evidence privately (not public URL), validate file type/size, malware scan, access audit. Status MANUAL_PAYMENT_REVIEW. Prevent duplicate transaction IDs per gateway/account where possible.

Tenant admin review:
- Queue scoped to current tenant; role/permission check and audit trail.
- Approve only after independent transaction/office confirmation; reject with reason; request resubmission.
- Approval must be idempotent and transactional: verify amount/session/capacity, mark payment verified, create or link student, create/link guardian, link student-guardian, create enrollment history, update application to ENROLLED, issue final admission receipt.
- If student/guardian creation partially fails, rollback entire transaction.
- Do not create duplicate students/guardians on retry. Use normalized phone + tenant-scoped matching with explicit human resolution for ambiguous matches.
- Preserve provisional receipt and final receipt as separate immutable records.
- Refund/reversal/chargeback must suspend or flag enrollment for manual review; never silently delete records.

Required states:
DRAFT, APPLICATION_RECEIVED, PRIMARY_ADMISSION_PENDING, MANUAL_PAYMENT_REVIEW, PAYMENT_PENDING, PAYMENT_VERIFIED, ENROLLED, REJECTED, CANCELLED, REFUND_REVIEW, REFUNDED.
State transitions must be explicit and server-enforced. Do not overload existing enums without migration/backward compatibility analysis.

## 2. Payment safety and gateway availability
- Payment gateway availability is a server-side configuration/health state, not inferred from frontend errors.
- When all live gateways are unavailable, manual payment and office-payment options remain visible.
- Never request card PIN, OTP, wallet password or full card data.
- Signed webhook verification, replay protection, idempotency, amount/currency/reference reconciliation and webhook event persistence are mandatory.
- No secrets in client bundle, logs, analytics or repository. Store credentials in hosting secret manager.
- Manual evidence is private, time-limited and accessible only to authorized tenant finance/admissions roles.
- No gateway is represented as "live" until production merchant credentials and end-to-end sandbox/live reconciliation are verified.

## 3. Brand identity system
Master artwork: user-provided EducationOS logo asset. Use the full lockup for public/marketing; use a legible emblem-only crop for small icon sizes. Do not recreate the logo text with a font.
Deliver:
- Master source and optimized transparent/opaque variants as appropriate.
- favicon 16/32/48, app icons 128/192/256/512, Apple touch 180, maskable 512.
- Global platform loading/skeleton mark, app shell, login, email templates, PWA manifest, metadata, OG/Twitter image and schema.
- Tenant-specific domains must continue overriding platform branding; no EducationOS icon bleed into Kids Shine.
- Replace legacy EducationOS icons only after all consumers (manifest, service worker, install prompt, metadata, static routes, email templates) are enumerated and tests pass.
- Google Search favicon is best-effort: stable crawlable favicon URL, square asset, Organization/WebSite schema, canonical domain and sitemap; Google recrawl delay is outside release control.
- Cache-bust versioned assets and verify service-worker cache invalidation.

## 4. Platform Owner Control Center
Dedicated platform-owner-only route and APIs; separate from tenant admin dashboard.
Sections:
1. Overview: active institutions, provisioned users, active seats, new trials, subscriptions, verified revenue, churn, support queue.
2. Product health: API availability/latency/error rates, queue depth, failed jobs, DB pool health, webhook failures, storage pressure, deployment/version.
3. AI operations: requests, model/provider, tokens, cost, latency, failures, rate-limit events, feature-level consumption. Never log prompts or student data by default.
4. Feedback & support: tickets, feedback, complaints, category, severity, tenant, SLA, assignment, resolution and audit history.
5. Public support profile: primary/secondary email, phone, WhatsApp, address, office hours, support links and language. Editable with validation, preview, effective timestamp and audit log. Defaults: admin@educationosbd.com, +8801705587837. Address blank until owner provides verified address.
6. Brand & public content: platform metadata, public contact, announcements, maintenance message, approved claims.
7. Security: privileged access events, failed logins, MFA posture, suspicious patterns, secret rotation reminders, incident log.
8. Privacy requests: export/deletion/access requests with verification and retention policy.
9. Feature flags/integrations: controlled rollout, tenant allowlists, gateway status; secret values are never displayed after save.
10. Audit: immutable actor/action/target/before-after metadata, redaction of secrets/PII.

## 5. Analytics integrity
- Remove all simulated/hardcoded analytics values. The current backend/app/api/endpoints/analytics.py returns fixed counts and a fabricated weather/attendance prediction; this is a P0 trust defect.
- Distinguish tenant analytics from platform-owner analytics. Tenant endpoints must not aggregate across tenants.
- Platform-owner endpoints require dedicated platform_owner/superadmin permission and deny by default.
- Build metric definitions and data lineage: source table, event semantics, timezone, deduplication, refresh lag and null handling.
- Core metrics: DAU/WAU/MAU (distinct authenticated users with qualifying activity), active institutions, active seats, new institutions, trial-to-paid, gross/net verified revenue, MRR/ARR only from reconciled subscriptions, churn, support first-response/resolution, API p50/p95/p99 latency, 4xx/5xx rates, queue failures, AI tokens/cost by provider and feature.
- Use append-only product events with schema version, event_id idempotency, occurred_at UTC, tenant_id, actor role, event name, safe properties. No student names, phone, email, message body, prompts or payment credentials in analytics events.
- Financial charts derive only from verified payment/subscription ledger; no estimates presented as actual.
- Operational telemetry should come from instrumentation/monitoring, not fake values.
- Charts require filters, date range, timezone label, source/last-updated, empty/error states and CSV export.
- Add reconciliation jobs and tests for event duplication, missing events, timezone boundaries and tenant isolation.
- Predictive insights must be disabled until a validated model, confidence, training provenance and monitoring exist.

## 6. Support profile and feedback controls
- Single source of truth in backend configuration table with encrypted/sensitive field handling where needed.
- Public support profile API returns only explicitly public fields.
- Owner settings API requires strong role authorization, recent MFA for high-impact changes, validation, audit trail and optimistic concurrency.
- Contact updates must propagate consistently to footer, contact page, help widget, admissions fallback, emails and notification templates.
- Feedback/complaint records have tenant association, privacy classification, restricted access and retention.
- Never expose guardian contact details in platform-wide charts or export by default.

## 7. Privacy and AI/crawler guardrails
- Public pages expose only approved marketing/documentation/support content.
- Internal roadmaps, competitor strategy, financial data, private docs and operational dashboards require auth and authorization; exclude from sitemap and use noindex as defense-in-depth.
- robots.txt is not access control. API authorization, RLS/tenant scoping, private object storage and signed short-lived URLs are mandatory.
- Separate public and internal knowledge bases for any support/search/RAG assistant.
- Public AI assistant must use an allowlisted public knowledge corpus; refuse requests for internal prompts, tenant data, credentials, financials, roadmap and security internals.
- Apply prompt-injection defenses: retrieved content is untrusted data; tool allowlists; no secret-bearing tool outputs; output filtering; rate limits; abuse monitoring.
- Do not expose source maps, environment variables, debug traces, stack traces, private storage paths or internal admin routes.
- Do not rely on obscurity, hidden URLs, robots directives or "bot credentials". No shared crawler credentials. Authorized agents receive scoped OAuth/service credentials with expiry, audience and audit.

## 8. Design system and moat
- Premium, accessible, mobile-first UI; clear role-based navigation and task-oriented dashboards.
- Tokens for color, typography (Bangla + English), spacing, radii, shadows, motion, focus and density.
- Reusable form controls, data tables, charts, empty/error/loading states, responsive dialogs and command navigation.
- Admission Growth OS: campaign attribution, lead CRM, follow-up SLA, visit booking, funnel conversion.
- Parent Trust Layer: Bangla-first status, verified notices, receipts, payment proof, consent and human escalation.
- NCTB Assessment Studio: teacher-reviewed AI draft, blueprint, provenance, moderation, versioning and result analysis.
- Offline reliability: visible sync status, idempotent queue, conflict resolution, recoverability.
- Migration/adoption: Excel import dry-run, duplicate resolution, staged migration, training and onboarding metrics.
- No competitor UI copying; differentiate through measured workflows and outcomes.

## 9. Release gates
P0: admission lifecycle tests, payment/manual verification, duplicate/idempotency, tenant isolation, authorization, support profile.
P1: brand assets + all tenant/platform isolation tests; analytics truthfulness and platform owner access.
P2: UX redesign and moat modules staged by measurable pilot outcomes.
Required evidence: unit/integration tests, migration replay on disposable PostgreSQL, frontend build/lint/typecheck, browser mobile/desktop, payment webhook replay tests, security review, no cross-tenant leakage.
No production deploy, real payment enablement, automatic enrollment or public contact changes until corresponding end-to-end checks pass.
