# EducationOS Competitive Intelligence — EduOS (Bangladesh)
Date: 2026-12-22
Competitor: https://eduos.bd/
Scope: public website claims only; no private product/account access.

## Executive assessment
EduOS is a direct Bangladesh school ERP competitor. Its proposition is simple and outcome-led: attendance, fees, results, AI question papers and parent communication in one Bangla/English app. It markets to schools, madrasas, colleges and coaching centres.

## Publicly advertised capabilities
- AI question paper generation from NCTB syllabus and board questions; MCQ, creative and primary formats.
- Results, GPA, merit lists, mark sheets, tabulation, admit cards and Excel marks import.
- Mobile attendance and advertised ZKTeco/Hikvision device integration.
- Android teacher, student and guardian apps with separate logins.
- Notices, app notifications, in-app voice messages and SMS.
- Monthly fees, invoices, dues, receipts, payroll and ledger.
- School website, custom domain option, configurable classes/subjects/exams/fees.
- Free trial; public FAQ says no card required and no automatic charge after trial.
- SMS billed separately; in-app notifications/voice messages advertised without SMS cost.
- Institution data ownership and separation/backups are vendor claims.

Pricing and exact trial duration were not visible in the public content reviewed. Product depth, customer counts, uptime, support SLA, security implementation, app ratings and integration quality remain unverified.

## EducationOS positioning observed
EducationOS emphasizes multi-tenant operations, NCTB grading, attendance, fee reconciliation, human-reviewed AI, institutional CMS, RBAC, PostgreSQL RLS and offline PWA. Its architecture story is more technical, but buyer outcomes are less immediately legible.

## Critical gap analysis
1. Messaging: EduOS leads with familiar jobs-to-be-done. EducationOS should lead with school-owner outcomes, then prove architecture.
2. Parent experience: competitor promotes native Android apps, voice and notifications. Validate actual parent-facing parity; never advertise roadmap features as shipped.
3. Attendance hardware: competitor advertises named device integrations. Either certify specific integrations or differentiate with offline-first attendance and auditable reconciliation.
4. Academic workflow: competitor emphasizes AI papers and Excel imports. Deepen NCTB assessment workflows: blueprinting, question provenance, teacher moderation, versioning and analytics.
5. Onboarding: competitor claims assisted setup. EducationOS needs import tooling, implementation playbooks, training and a support SLA operations can meet.
6. Trust: publish evidence-based privacy, backup, export, recovery and incident-response documentation; avoid absolute security claims.
7. Pricing: competitor's visible page offers a free trial without visible numeric rates. EducationOS pricing is pending owner approval; offer a scoped pilot and official quote, not conflicting unapproved prices.
8. Conversion: Kids Shine's application relies on an OPEN AdmissionSession and eligible classes. The options endpoint is /api/v1/public/site/admissions/options. No active session must be invented.

## Defensible EducationOS moat
- Bangladesh-first Institutional Operations Graph: admissions -> student lifecycle -> attendance -> assessment -> finance -> guardian communication.
- NCTB Assessment Studio: blueprinting, question bank, moderated AI drafts, difficulty/cognitive distribution, versioning, export and result analysis.
- Parent Trust Layer: Bangla-first mobile experience, verified notices, attendance/fee transparency, secure application status, consent and human escalation.
- Offline Reliability: sync queue, conflict resolution, idempotency and visible last-sync state, proven on low-end Android and weak networks.
- Admission Growth OS: source/UTM/QR attribution, lead response SLA, follow-up pipeline, visit scheduling and enrollment analytics.
- Migration & Adoption moat: Excel import mapping, validation preview, duplicate resolution, staged migration, training and onboarding health checks.
- Institution-owned data: documented export, backup/restore evidence, role-scoped access and practical exit path.
- AI Governance: Bangla/English teacher copilot with curriculum provenance, citation, teacher approval and no autonomous high-impact decisions.

## 90-day plan
### Days 0–15: Trust and conversion
- Fix admission options loading/error state and verify real OPEN session configuration.
- Complete school domain/social metadata and in-app browser tests.
- Rewrite homepage around buyer outcomes; put technical proof in architecture/security sections.
- Publish truthful feature matrix: available, pilot, roadmap.
- Establish analytics without student PII.

### Days 16–45: Adoption and workflow depth
- Excel import wizard with dry-run, validation and rollback.
- Admission CRM, follow-up ownership, response-time dashboard and attribution.
- Guardian workflows tested on low-end Android and slow connections.
- Teacher-reviewed NCTB assessment workflows after pilot validation.
- Onboarding playbook, training and escalation.

### Days 46–90: Evidence-led differentiation
- Run 2–3 controlled institutional pilots with signed scope and measured baselines.
- Publish anonymized case studies only with consent and measured outcomes.
- Publish uptime/backup/recovery reporting only when monitoring evidence exists.
- Validate hardware integrations against real devices/APIs before advertising.
- Use pilot outcomes to set packaging and pricing.

## Metrics
Qualified demo-to-pilot conversion; time to first attendance/fee workflow; migration error rate; onboarding completion; guardian active usage; notification delivery; admission completion and response time; teacher adoption; AI draft acceptance/edit rate; offline sync success/conflict rate; support hours per school; gross margin; retention and expansion.

## Evidence limits
Based on public pages fetched 2026-12-22. Competitor claims are attributed as advertised, not independently validated. Do not claim EducationOS is superior without comparative pilot evidence.
