# EducationOS + Kids Shine — Production Remediation Baseline

**Generated:** 2026-12-17  
**Repository:** `https://github.com/TashfinYousuf/School_OS`  
**Primary Branch:** `main` (`bd6a91c39e25cd2fa4421538fe1cfb36251829ca`)  
**Remediation Branch:** `fix/public-site-legal-commercial-remediation` (branched cleanly from `main`)  
**Platform Domain:** `https://educationosbd.com`  
**Flagship Tenant Domain:** `https://kidsshinebd.com` (`slug: kidsshine`, `tenant_id: 1dcd99ff-0c62-4a45-a6d9-a06a6b5b3b31`)

---

## 1. Architecture & Runtime Inventory

| Subsystem | Observed Reality | Status |
|---|---|---|
| **Frontend Framework** | Next.js `16.4.5` (App Router, `proxy.ts`, React 19, TypeScript, Tailwind CSS) | `VERIFIED` |
| **Backend Framework** | FastAPI + SQLAlchemy 2 + Alembic + Pydantic v2 + PostgreSQL (`psycopg2`) | `VERIFIED` |
| **Database & Migration Head** | Supabase PostgreSQL pooler; single Alembic head `c2d3e4f5a6b7` (0 schema drift verified) | `VERIFIED` |
| **Multi-Tenant Domain Routing** | `frontend/proxy.ts` + `frontend/lib/tenant-domain.ts` + `backend/app/api/endpoints/domains.py` (`resolve-domain`) | `VERIFIED` |
| **Kids Shine Public Website** | 18 public institutional routes under `/school/[slug]/*` + `/sitemap.xml` + `/robots.txt`, verified live on `kidsshinebd.com`, `www.kidsshinebd.com` (`308`), `kidsshine.educationosbd.com` (`noindex, follow`), `admin.kidsshinebd.com` (`307 -> /login`) | `VERIFIED` |
| **Public Commercial Landing Page** | `frontend/app/page.tsx` renders legacy static `<PricingTable />`, contains prohibited claim `"Guarantees zero cross-institution data leakage"`, conflicting trial lengths (`14-day` vs `30-day`), and unqualified `"immutable audit logging"` / `"Automated WhatsApp"` claims | `BROKEN` |
| **Pricing & Commercial Model** | `backend/app/services/pricing_engine.py` (`IS_OWNER_APPROVED = False`, 15% annual discount, graduated 12/10/8 BDT) conflicts with legacy `APPROVED_PLANS` (static tiers, 10-for-12 annual discount) in `frontend/lib/plans.ts` & `PricingTable.tsx` and unapproved add-on prices in `frontend/app/pricing/page.tsx` (`৳0.80` WhatsApp) | `PENDING_APPROVAL` / `BROKEN` |
| **Legal Policy Pages** | `/legal/privacy`, `/legal/terms`, `/legal/refund`, `/legal/cancellation` contain placeholder emails (`privacy@schoolos.app`, `billing@schoolos.app`), unverified legal entity `"EducationOS Technologies"`, unapproved `99.9%` SLA, `14-day money-back guarantee`, `5-7 business days`, `7-day` vs `14-day` grace period contradictions, and lack `noindex` metadata | `BROKEN` / `PENDING_APPROVAL` |
| **CI Pipeline** | `.github/workflows/ci.yml` runs compileall, ruff, `app.main` import, `backend/scripts/check_hardcoded_tenant.sh`, frontend `tsc`, `eslint`, `npm test`, `next build` | `VERIFIED` |
| **Cloudflare R2 Storage** | On `main` (`bd6a91c`), backend relies on local filesystem fallback on Render unless R2 credentials are configured (Sprint 7 R2 implementation lives on separate branch `feat/sprint7-website-infrastructure`) | `IMPLEMENTED_UNVERIFIED` |
| **Live Payment Gateways (bKash / Nagad / SSLCommerz)** | Sandbox/manual TrxID reconciliation (`Mode A`) is active; live merchant gateway checkout is not verified for production | `PENDING_APPROVAL` |

---

## 2. Public Route Inventory

- **EducationOS Marketing & Public Routes:** `/`, `/about`, `/mission`, `/solutions`, `/solutions/schools`, `/solutions/colleges`, `/solutions/academies`, `/features`, `/pricing`, `/security`, `/technology`, `/docs`, `/help`, `/contact`, `/support`, `/onboard`, `/login`, `/forgot-password`, `/reset-password`, `/activate`, `/verify-email`, `/verify-otp`, `/legal/privacy`, `/legal/terms`, `/legal/refund`, `/legal/cancellation`, `/robots.txt`, `/sitemap.xml`.
- **Tenant Institutional Website Routes (`/school/[slug]/*`):** `/`, `/about`, `/mission-vision`, `/principal-message`, `/administration`, `/academics`, `/programs`, `/class-routine`, `/exam-schedule`, `/marks-distribution`, `/admissions`, `/fee-structure`, `/notices`, `/events`, `/gallery`, `/teachers`, `/parent-portal`, `/contact`, `/sitemap.xml`, `/robots.txt`.

---

## 3. Historical Reports Contradicted or Superseded by Current Code

1. **`EXECUTION_STATE.md` (2026-11-22):** Reports baseline `537740a`, Alembic head `f8a9b0c1d2e3`, 246 backend tests, 91 frontend tests, and 57 static routes — superseded by `main` (`bd6a91c`, Alembic head `c2d3e4f5a6b7`, 111+ frontend tests, 281+ backend tests, 18-route Kids Shine site). Also inaccurately lists Kids Shine location as Dhaka instead of Nazrul Avenue, Kandirpar, Cumilla.
2. **`CRASH_RECOVERY_MANIFEST.md` (2026-11-14):** Reports baseline `3179bbf` and Alembic head `407a7716be83` — superseded by later migrations through `c2d3e4f5a6b7`.
3. **`docs/PRICING_APPROVAL_REQUIRED.md` (2026-11-09):** Proposed ৳2,500/3,500/4,500 base fee + 15/12/10/8 student tiers + 10-for-12 annual — superseded by `docs/COMMERCIAL_OWNER_APPROVALS.md` (2026-11-11) & `backend/app/services/pricing_engine.py` (`IS_OWNER_APPROVED = False`, ৳1,500 base + 12/10/8 tiers + 15% annual discount). Neither pricing proposal has formal owner ratification yet.
4. **Public Legal & Marketing Pages:** Present unapproved commercial claims (`14-day` / `30-day` free trial, `99.9%` SLA, `14-day money-back guarantee`, `privacy@schoolos.app`, `billing@schoolos.app`) directly contradicting `docs/COMMERCIAL_OWNER_APPROVALS.md` and actual backend billing code.
