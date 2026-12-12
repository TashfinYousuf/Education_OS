# Performance & Tenant-Isolated Caching Policy

**Modules:** `frontend/proxy.ts`, `frontend/lib/website-api.ts`, `frontend/next.config.ts`, `backend/app/api/endpoints/website.py`

---

## 1. Zero Cross-Tenant Cache Leakage Invariants

Multi-tenant routing maps distinct domains and platform subdomains onto shared Next.js infrastructure (`/school/[slug]/*`). The primary invariant is **a response generated for Tenant A must never be served to Tenant B or to an anonymous visitor requesting a draft**:

1. **Host-Keyed Edge Response Variance:**
   - Every tenant rewrite emitted by `frontend/proxy.ts` sets `Vary: Host, X-Forwarded-Host` and non-sensitive `X-EducationOS-Tenant-Slug`.
2. **Strict No-Store Controls on Sensitive Surfaces:**
   - `frontend/proxy.ts` forces `Cache-Control: private, no-store, max-age=0` whenever:
     - `?preview_token=...` is present (also adds `X-Robots-Tag: noindex, nofollow`)
     - Request path targets `/dashboard/*`, `/login*`, `/activate*`, `/portal*`, or `/api/*`
     - An unrecognized hostname resolves to `/domain-not-found` (`404`)
3. **Tenant-Isolated Client Request Deduplication:**
   - All public SSR data fetchers in `frontend/lib/website-api.ts` (`fetchPublicBootstrap`, `fetchPublicNotices`, `fetchPublicAcademics`, `fetchPublicGallery`, `fetchPublicTeachers`, `fetchPublicFees`, `fetchPublicEvents`, `fetchPublicExams`, `fetchPublicMarksDistribution`, `fetchPublicLeadership`) use `React.cache(...)` (with a safe identity fallback under non-Next Node test runners).
   - Because `React.cache` is scoped strictly to a single inbound React Server request lifecycle and keyed by `(slug, previewToken, ...)` arguments, it eliminates duplicate `/bootstrap` roundtrips between `generateMetadata`, `SchoolSiteLayout`, and child pages without sharing state across HTTP requests or tenants.
4. **CDN Only DNS & Next.js Media Optimization:**
   - Cloudflare DNS records for apex/www/admin operate in DNS Only mode forwarding directly to Vercel Edge TLS, letting Next.js & Vercel CDN manage per-host dynamic SSR cleanly while immutable media assets return `ETag` and `Cache-Control: public, max-age=300` (never cached publicly during `?preview_token` requests).
   - `frontend/next.config.ts` sets `htmlLimitedBots: /.*/` so dynamic tenant `<title>`, `<meta name="description">`, favicon, and Open Graph tags render deterministically inside `<head>` on first byte rather than streaming at the bottom of `<body>`.
5. **Explicit Revision-Aware Cache Flush:**
   - Both School Admins (`POST /api/v1/website/admin/cache/invalidate`) and Super Admins (`POST /api/v1/tenants/{id}/cache/invalidate`) bump `WebsiteConfig.cache_version` and purge backend institution/domain caches immediately.
