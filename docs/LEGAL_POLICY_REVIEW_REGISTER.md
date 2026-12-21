# EducationOS — Legal Policy Review & Owner Decision Register

**Generated:** 2026-12-17  
**Governance Source:** `frontend/lib/legal-policies.ts`  
**Current Policy State:** `PENDING_LEGAL_REVIEW` (search indexing disabled via `frontend/app/legal/layout.tsx` `robots: { index: false, follow: false }` until `status === "PUBLISHED"`).

---

## 1. Unresolved Owner & Legal Counsel Decisions

| Decision ID | Policy Area | Current Placeholder / Draft Position | Required Owner / Legal Input | Status |
|---|---|---|---|---|
| **LEG-01** | Registered Legal Entity Name | Referred to only as `EducationOS` platform (removed unverified `"EducationOS Technologies"`) | Provide exact registered company / proprietorship name & registration number | `PENDING_LEGAL_REVIEW` |
| **LEG-02** | Registered Office Address | Omitted from public policy drafts rather than fabricating | Provide official legal notice mailing address in Bangladesh | `PENDING_LEGAL_REVIEW` |
| **LEG-03** | Official Legal, Privacy & Billing Emails | Removed placeholder `@schoolos.app` addresses; routed to `/contact` | Confirm monitored `@educationosbd.com` addresses (e.g. `privacy@`, `legal@`, `billing@`) | `PENDING_LEGAL_REVIEW` |
| **LEG-04** | Governing Law & Dispute Forum | Removed unapproved mandatory Dhaka arbitration clause | Legal counsel to draft governing law, jurisdiction, and dispute resolution clause | `PENDING_LEGAL_REVIEW` |
| **LEG-05** | Data Retention & Deletion Schedule | Removed unverified 90-day automated purge guarantee | Owner & legal counsel to approve post-cancellation retention window & deletion SLA | `PENDING_LEGAL_REVIEW` |
| **LEG-06** | Unpaid Grace Period | `COA-14` proposes 14 days read-only; old Terms stated 7 days | Owner to ratify single authoritative grace period across billing code and Terms | `PENDING_APPROVAL` |
| **LEG-07** | Refund Eligibility & Timeline | Removed unapproved 14-day money-back guarantee, automatic annual proration, and 5–7 day refund SLA | Owner to ratify final refund rules and payment-gateway-compatible timelines | `PENDING_APPROVAL` |
| **LEG-08** | Uptime SLA | Removed unapproved 99.9% uptime SLA and 48-hour maintenance notice | Decide whether to offer a separate paid Enterprise SLA addendum once monitoring exists | `PENDING_APPROVAL` |
| **LEG-09** | Limitation of Liability & Indemnity | Placeholder disclaimer pending counsel drafting | Legal counsel to draft liability cap and institutional indemnity wording | `PENDING_LEGAL_REVIEW` |
| **LEG-10** | Minor / Student Consent Framework | Places primary consent responsibility on subscribing institutions | Counsel to verify alignment with Bangladesh digital/personal data regulations | `PENDING_LEGAL_REVIEW` |

---

## 2. Evaluation of Optional Additional Legal Pages (Phase 3.5)

| Candidate Document | Operational Need Assessment | Recommendation |
|---|---|---|
| **Cookie Policy** | Covered concisely in Privacy Policy Section 14 (essential auth/preference cookies + PWA storage; zero ad trackers). | Defer standalone page until optional third-party analytics is enabled. |
| **Acceptable Use Policy (AUP)** | Core prohibitions covered in Terms of Service Section 5. | Defer standalone page until self-serve multi-school public signups launch. |
| **Data Processing Agreement (DPA)** | Needed when onboarding formal enterprise schools/colleges requiring signed controller/processor schedules. | Draft with legal counsel as a downloadable/contractual PDF addendum. |
| **Security & Responsible Disclosure** | `/security` page already publishes technical architecture overview. | Add dedicated `security@educationosbd.com` contact once mailbox is provisioned. |
| **Service Level Agreement (SLA)** | No automated uptime monitoring or contractual SLA credits exist yet. | Do **not** publish until monitoring and commercial SLA terms are approved. |
