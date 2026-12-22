# Legal & Commercial Policy Validation — Owner Approval Checklist

**Status:** All published legal policy drafts remain flagged `PENDING_LEGAL_REVIEW` until signed off by the founder and legal counsel.  
**Verified Support Identity:** `admin@educationosbd.com` · Phone/WhatsApp: `+8801705587837`

---

## Policy-vs-Code Verification Matrix

| Policy | Route | Code Alignment | Unsupported Claims Excluded? |
|---|---|---|---|
| Privacy Policy | `/legal/privacy` | Aligned with tenant isolation, private uploads (`is_public=False`), rate limiting, and audit logging. | Yes — no fabricated DPO name, retention period, or compliance certification. |
| Terms of Service | `/legal/terms` | Aligned with institutional SaaS model and role-based access. | Yes — no fabricated legal entity registration number, trade license, or SLA uptime guarantee. |
| Refund Policy | `/legal/refund` | Aligned with invoice review and manual reversal/refund flagging (`admission.payment_refund_flagged`). | Yes — no automatic money-back guarantee or fixed refund timeline promised. |
| Cancellation Policy | `/legal/cancellation` | Aligned with stopping future renewals without immediate data destruction. | Yes — no invented early termination fees or auto-refund formulas. |
| Payment Policy | `/legal/payment` | **Added in this branch.** Explicitly documents office counter payment, manual payment evidence (`UNDER_REVIEW`), server-verified live gateway status (`available: false` when unconfigured), provisional vs final receipts, and duplicate TxID protection. | Yes — does not claim live bKash/Nagad/SSLCommerz activation until credentials are verified in production. |

---

## Decisions Requiring Explicit Owner / Legal Sign-Off

1. **Legal Entity Identity:** Registered legal company name, jurisdiction, trade license / RJSC registration (if applicable), and verified postal office address (currently left blank in `/api/v1/platform/public/support-profile` until entered by the owner in `/dashboard/platform`).
2. **Commercial Trial & Pricing Rules:** Confirm exact official trial duration (e.g., 14 days vs 30 days — note `email_templates.py` currently references a 30-day trial in `school_registration_confirmation` while older UI text said 14-day pilot; neutralized in `platform/page.tsx` pending owner decision).
3. **Refund & Cancellation SLA:** Formal review window and approved refund processing rules for institutional SaaS subscriptions and school admission fees.
4. **Data Retention & Deletion Policy:** Exact retention window for archived tenant backups, student academic records, admission applications, and payment evidence after offboarding.
5. **Minor / Student Data Consent Wording:** Legal counsel review of guardian declaration and contact consent language for Bangladesh minors.
6. **Live Payment Gateway Merchant Contracts:** Production approval and credentials for bKash, Nagad, and/or SSLCommerz prior to switching `online_gateway.available` to `true`.
