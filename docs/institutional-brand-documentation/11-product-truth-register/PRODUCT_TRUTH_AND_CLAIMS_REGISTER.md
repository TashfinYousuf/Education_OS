# EducationOS — Product Truth & Claims Register

**Version:** 2.0 · **Reviewed:** 2026-12-31  
**Purpose:** Approval reference for product, sales, website, partner and printed customer claims.

## 1. Evidence hierarchy

Current source and migrations → current tests → environment-specific deployment evidence → approved documentation. A code path is not proof of a live external integration. Historical audit reports remain historical unless their date, commit and scope match the current release.

## 2. Status vocabulary

- **Implemented:** relevant source exists.
- **Tested:** named automated/manual tests passed on a specified commit and environment.
- **Deployed:** exact commit is running in an identified environment.
- **Live verified:** a defined user journey passed after deployment.
- **Configuration dependent:** provider credentials, approval, DNS, storage, entitlement or tenant setup is required.
- **Roadmap / unverified:** do not present as generally available.

## 3. Code-evidenced capability matrix

| Capability | Source evidence | Customer-safe wording | Restrictions |
|---|---|---|---|
| Multi-tenant institution model | `models/tenant.py`, `models/workspace.py`, `core/tenant_guard.py`, `core/database.py` | “Designed for separate institutional workspaces with layered tenant controls.” | Never say impossible to breach. |
| Role and permission controls | `core/rbac.py`, `api/deps.py`, endpoint dependencies | “Access is governed by role and permission checks.” | Do not imply every workflow has been independently audited. |
| School administration | `institution.py`, `students.py`, `teachers.py`, `academic.py` | “Manage core institutional, student, staff and academic records.” | Do not claim unverified regulatory integrations. |
| Admission workflow | `admissions.py`, `models/admission.py` | “Manage application intake, review and enrollment workflows.” | Application or provisional receipt is not confirmed admission. |
| Attendance | `attendance.py`, `frontend/lib/offline/` | “Digital attendance with supported offline queue and synchronization workflows.” | No universal biometric/facial-recognition claim. |
| Assessment and results | `exams.py`, `question_papers.py`, `results.py`, `academy.py` | “Support examination, question-paper and result workflows.” | Do not promise error-free automatic grading. |
| Guardian/student experience | `guardians.py`, `auth.py`, student routes | “Role-controlled student and guardian experiences.” | Account provisioning and relationship verification require UAT. |
| Finance | `finance.py`, `models/finance.py` | “Digital fee and finance record workflows.” | No automatic bank settlement claim. |
| Public website and CMS | `website.py`, `frontend/app/school/[slug]/` | “Tenant-branded website with public content and CMS workflows.” | Custom domains require verification/configuration. |
| AI and learning | `ai.py`, `learning_studio.py`, AI service modules | “AI-assisted learning and academic workflows, subject to provider, quota and review controls.” | No guaranteed accuracy or autonomous high-stakes decisions. |
| SaaS subscription billing | `billing.py`, `pricing_engine.py`, billing models | “Subscription and billing workflows are implemented; provider availability depends on configuration.” | Do not claim every gateway is live. |
| Email/SMS/WhatsApp | `email.py`, `communication.py`, `notifications.py` | “Communication integrations are supported where providers and credentials are configured.” | No guaranteed delivery. |
| Object storage | `storage_service.py`, `core/config.py` | “Storage is abstracted for local and S3-compatible backends.” | Do not claim all tenants use Cloudflare R2 without environment evidence. |
| PWA | manifest, service-worker and offline modules | “Installable web-app experiences are available on supported browsers.” | Do not claim app-store native apps. |

## 4. Commercial claims requiring approval

The frontend plan definitions are in `frontend/lib/plans.ts`. The dynamic pricing governance flag currently sets `IS_OWNER_APPROVED = false`. Older catalogue documents may not match the current backend billing service.

Therefore, do not publish prices, discounts, trial duration, student limits, AI quotas, SLAs or add-on costs from historical documents without written commercial approval and backend/frontend parity verification. Use an institution-specific written proposal for pilot scope and fees.

## 5. Customer proof

Kids Shine International School is referenced in the repository as a pilot institution. Do not imply public endorsement, quantified results, testimonial or reference permission without written consent. Never invent adoption numbers, savings, uptime, student outcomes or ROI. Redact student/guardian data from screenshots.

## 6. Ethical persuasion standard

Use concrete institutional pain points—fragmented records, repeated entry, delayed communication, manual attendance and limited visibility—then demonstrate a relevant workflow. Explain implementation effort, dependencies and limitations before asking for a decision.

Prohibited: fabricated scarcity, fear-based child-safety messaging, guaranteed academic results, hidden fees, forced consent, preselected paid add-ons and unsupported competitor comparisons.

## 7. Publication checklist

- [ ] Every feature maps to current source.
- [ ] Every “live” claim has environment evidence.
- [ ] Prices and quotas are approved and synchronized.
- [ ] External integrations are labelled configuration-dependent.
- [ ] Customer logo/testimonial permission is recorded.
- [ ] No personal data or secrets are exposed.
- [ ] Security wording avoids absolutes and unsupported certifications.
- [ ] Bengali and English copies preserve the same meaning and limitations.

This register supersedes older sales claims where they conflict with this version; historical audit reports remain preserved for traceability.
