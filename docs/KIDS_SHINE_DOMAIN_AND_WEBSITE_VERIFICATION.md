# Kids Shine International School — Domain & Website Verification Report

**Generated:** 2026-12-17  
**Institution:** Kids Shine International School (KSIS), Nazrul Avenue, Kandirpar, Cumilla, Bangladesh  
**Tenant Slug:** `kidsshine`  
**Custom Domain:** `https://kidsshinebd.com`  
**Platform Subdomain:** `https://kidsshine.educationosbd.com`  
**Admin Subdomain:** `https://admin.kidsshinebd.com`

---

## 1. Live Production Route & Header Verification

Executed via read-only HTTPS requests without modifying DNS or production data:

| URL | HTTP Status | Canonical / Redirect Header | Indexing / Isolation Header | Result |
|---|---|---|---|---|
| `https://educationosbd.com/` | `HTTP/2 308` | `location: https://www.educationosbd.com/` | Separate EducationOS platform host | `VERIFIED` |
| `https://kidsshinebd.com/` | `HTTP/2 200` | `link: <https://kidsshinebd.com/>; rel="canonical"` | Dedicated KSIS institutional homepage | `VERIFIED` |
| `https://www.kidsshinebd.com/` | `HTTP/2 308` | `location: https://kidsshinebd.com/` | Canonical apex redirect | `VERIFIED` |
| `https://kidsshine.educationosbd.com/` | `HTTP/2 200` | `link: <https://kidsshinebd.com/>; rel="canonical"` | `x-robots-tag: noindex, follow` | `VERIFIED` |
| `https://admin.kidsshinebd.com/` | `HTTP/2 307` | `location: /login?tab=staff&host=admin.kidsshinebd.com` | Tenant staff login entry | `VERIFIED` |
| `https://kidsshinebd.com/about` | `HTTP/2 200` | `link: <https://kidsshinebd.com/about>; rel="canonical"` | Institutional About page | `VERIFIED` |
| `https://kidsshinebd.com/admissions` | `HTTP/2 200` | `link: <https://kidsshinebd.com/admissions>; rel="canonical"` | Admission circular & inquiry form | `VERIFIED` |
| `https://kidsshinebd.com/notices` | `HTTP/2 200` | `link: <https://kidsshinebd.com/notices>; rel="canonical"` | Live Notice Board | `VERIFIED` |
| `https://kidsshinebd.com/gallery` | `HTTP/2 200` | `link: <https://kidsshinebd.com/gallery>; rel="canonical"` | Privacy-cleared Campus Gallery | `VERIFIED` |
| `https://kidsshinebd.com/contact` | `HTTP/2 200` | `link: <https://kidsshinebd.com/contact>; rel="canonical"` | Campus address & contacts | `VERIFIED` |
| `https://kidsshinebd.com/fee-structure` | `HTTP/2 200` | `link: <https://kidsshinebd.com/fee-structure>; rel="canonical"` | Dynamic Fee Structure | `VERIFIED` |
| `https://kidsshinebd.com/teachers` | `HTTP/2 200` | `link: <https://kidsshinebd.com/teachers>; rel="canonical"` | Opt-in Teacher Directory | `VERIFIED` |
| `https://kidsshinebd.com/sitemap.xml` | `HTTP/2 200` | `link: <https://kidsshinebd.com/sitemap.xml>; rel="canonical"` | Tenant-scoped XML sitemap | `VERIFIED` |
| `https://kidsshinebd.com/robots.txt` | `HTTP/2 200` | `link: <https://kidsshinebd.com/robots.txt>; rel="canonical"` | Tenant-scoped robots rules | `VERIFIED` |

---

## 2. Security & Tenant Isolation Hardening Applied on Remediation Branch

1. **Removed Unverified `Tenant.domain` Fallback (`backend/app/services/website_service.py`):** Public hostname resolution now relies strictly on verified `TenantDomain` records and rejects inactive or soft-deleted tenants (`Tenant.is_active == True`, `Tenant.deleted_at IS NULL`).
2. **Prevented Static Edge Caching on Unknown Host 404 (`frontend/app/domain-not-found/page.tsx`):** Added `export const dynamic = "force-dynamic"` so unknown host rewrites never inherit immutable `s-maxage=31536000` caching.
3. **Preview & Control Path No-Store Enforcement (`frontend/proxy.ts`):** Forces `Cache-Control: private, no-store, max-age=0` (and `X-Robots-Tag: noindex, nofollow` on `?preview_token=`) across control and draft preview paths.
4. **Zero Hardcoded Tenant Branding:** Verified via `bash scripts/check_hardcoded_tenant.sh`.
