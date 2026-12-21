# Release Validation, Staging UAT Checklist & Rollback Plan
## PR #1 (`feat/ksis-domain-identity-admissions-growth`) — Dual-Brand Isolation (`kidsshinebd.com` + `educationosbd.com`)

**Date:** 2026-12-22  
**Branch:** `feat/ksis-domain-identity-admissions-growth`  
**Pull Request:** https://github.com/TashfinYousuf/School_OS/pull/1  
**Baseline Reviewed:** `e2ea7668d316d995e165800d55adfa21e3fe4c16`

---

## 1. Defects Identified & Fixed on Branch

1. **P0 — Hardcoded Tenant Branding Gate Failure (`check_hardcoded_tenant.sh`):**
   - `frontend/components/school-site/SchoolAdmissionsApplication.tsx`: Replaced hardcoded `"Kids Shine International School"`, `01971122084`, `8801705587837`, and `/admissions` back-navigation with dynamic `schoolName`, `brand.primary_phone`, `buildWhatsAppHref(...)`, and `useSchoolSiteContext(site.slug).href("/admissions")`.
   - `frontend/components/school-site/SchoolSubpages.tsx`: Replaced hardcoded `"Kids Shine International School"` fallback with `"Institutional Website"` and aligned `SchoolContactView` Google Maps pin priority with `SchoolSiteShell.tsx`.
2. **P0 — GitHub CI `frontend-checks` Failures (`npm run test`):**
   - Extracted `PLATFORM_MANIFEST` into `frontend/lib/platform-manifest.ts` so `frontend/app/manifest.json/route.ts` and `frontend/tests/test_stage11_pwa_installability.test.ts` share a Node-safe single source of truth without requiring static `public/manifest.json`.
   - Fixed double-escaped regex literal in `frontend/tests/test_ksis_domain_identity_admissions.test.ts:50` (`/23\.4589905%2C91\.1786901/`).
3. **P0 — OpenGraph Image Doubled Path & HTTP 500 for Social Crawlers:**
   - Replaced special Next.js file convention `app/school/[slug]/opengraph-image.tsx` (which injected doubled `/school/kidsshine/school/kidsshine/opengraph-image?...` metadata and deprecated `edge` runtime) with standard route handler `frontend/app/school/[slug]/opengraph-image/route.tsx` (`runtime = "nodejs"`).
   - Fixed Satori multi-child `<div>` error (`ADMISSIONS · ${session}`) and pre-fetched tenant logos into base64 data URIs with safe timeout + monogram fallback. Verified `HTTP/1.1 200 OK`, `content-type: image/png` (`98,903` bytes, valid PNG magic header) across `facebookexternalhit/1.1`, `Facebot`, and `WhatsApp/2.23.20.0`.
4. **P0 — OpenAPI Contract Drift:**
   - Updated `backend/openapi_contract.json` for additive routes `GET /api/v1/public/site/admissions/options` and `POST /api/v1/public/site/admissions/apply` + `PublicAdmissionApplicationPayload`.
5. **P1 — Public Admissions Apply Hardening (`backend/app/api/endpoints/website.py`):**
   - Enforced `online_application_enabled` (`403` when paused) and added idempotent duplicate application guard returning existing `application_number` (`is_duplicate: True`) without creating duplicate rows. Added regression test `test_public_admissions_origin_resolution_honeypot_dedupe_and_pii_safe_tracking`.
6. **P1 — EducationOS Root Social Metadata (`frontend/app/layout.tsx`):**
   - Added `metadataBase: new URL("https://educationosbd.com")`, `openGraph`, and `twitter` metadata (cleanly overridden by `app/school/[slug]/layout.tsx` on tenant hosts).

---

## 2. Staging / UAT Sign-Off Checklist (Run Before Merging or Deploying)

- [ ] **GitHub Actions CI:** Verify `backend-checks` and `frontend-checks` both pass on PR #1 after pushing fixes.
- [ ] **Vercel Preview Build:** Sign in to Vercel dashboard/CLI and confirm `Vercel – educationos` preview build succeeds cleanly (`dpl_76TttA9eQDTaNNR6DK499tvPb4jc` logs could not be inspected locally because Vercel MCP OAuth requires user sign-in).
- [ ] **Dual-Brand Domain Isolation (Staging / Preview):**
  - [ ] `kidsshinebd.com/`: Title, favicon, Apple icon, manifest (`/manifest.json`), `og:image`, and `twitter:image` show ONLY Kids Shine International School (zero EducationOS icon/manifest/shortcuts).
  - [ ] `educationosbd.com/`: Title, favicon, Apple icon, manifest (`/manifest.json`), `og:image`, and `twitter:image` show ONLY EducationOS.
  - [ ] `www.kidsshinebd.com/` redirects `308` -> `https://kidsshinebd.com/`.
  - [ ] `kidsshine.educationosbd.com/` serves `X-Robots-Tag: noindex, follow` + canonical pointing to `https://kidsshinebd.com/`.
- [ ] **Service Worker Cleanup on Existing Devices:** Open `https://kidsshinebd.com` on a mobile device that previously visited the old build; confirm DevTools Application -> Service Workers unregisters any legacy `/sw.js` and deletes `educationos-shell-*` / `educationos-static-*` caches.
- [ ] **Live Social Debugger Scrape:** Run `https://kidsshinebd.com` and `https://educationosbd.com` through Meta Sharing Debugger and send test links in WhatsApp/Messenger to verify preview cards render cleanly over public HTTPS.
- [ ] **Google Maps Directions:** Tap "View Campus Location" in Footer and "Get directions in Google Maps" on `/contact` at 390px mobile; verify destination matches `23.4589905, 91.1786901` (`Kids Shine International School Comilla, Ranir Bazar Road, Opposite of Trauma Hospital, Nazrul Avenue, Kandirpar, Cumilla 3500`, resolved from `https://maps.app.goo.gl/tmWXYjUcu1GkECn46?g_st=ac`).
- [ ] **Admissions Flow E2E:** Submit a synthetic test application on `/admissions/apply`, verify confirmation reference, verify duplicate retry returns the same reference without a second DB row, verify `/admissions/track` rejects wrong last-4 digits and exposes zero PII, and clean up the synthetic test row afterward.
- [ ] **Mobile & Desktop Visual Check:** Inspect 390px mobile and 1440px desktop on `/`, `/admissions`, `/admissions/apply`, `/contact`, and `educationosbd.com/` + `/pricing` for zero horizontal overflow and clean EN/BN switching.

---

## 3. Rollback Plan

- **Database Impact:** Zero Alembic migrations added (`c2d3e4f5a6b7` unchanged; `0` schema drift). No DB rollback required.
- **Frontend Rollback (Vercel):** Promote previous production deployment (`bd6a91c`) in Vercel Deployments -> Instant Rollback (< 30s).
- **Backend Rollback (Render):** Roll back Render service to previous commit `bd6a91c` or run `git revert` on PR #1 merge commit (zero breaking API or schema changes).
- **DNS / Env Rollback:** Not applicable — no DNS records, environment variables, or payment settings were altered.
