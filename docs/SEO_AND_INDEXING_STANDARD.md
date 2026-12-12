# SEO, Canonicalization & Indexing Standard

**Modules:** `frontend/app/school/[slug]/layout.tsx`, `frontend/lib/school-metadata.ts`, `frontend/app/school/[slug]/sitemap.xml/route.ts`, `frontend/app/school/[slug]/robots.txt/route.ts`, `frontend/app/school/[slug]/manifest.webmanifest/route.ts`

---

## 1. Tenant-Independent Identity & Icons

Each tenant controls its own search identity independently of Education OS branding:
- **Favicon & Apple Touch Icon:** Generated dynamically per request via `icons: { icon, shortcut, apple }` resolving `brand_identity.favicon_url` / `apple_touch_icon_url` (with safe fallback to tenant `logo_url`).
- **PWA Web App Manifest (`/manifest.webmanifest`):** Served dynamically per hostname with the tenant's own `name`, `short_name`, `description`, theme colors, and tenant icons — zero hardcoded Education OS branding on institution sites.
- **Google Search Console Ownership:** Tenant admins enter `seo_settings.google_site_verification` in `/dashboard/website`, rendered cleanly via Next.js Metadata `verification: { google }`.
- **Social Cards:** Open Graph (`en_US`, alternate `bn_BD`) and Twitter `summary_large_image` resolve `seo_settings.social_thumbnail_url || og_image_url || brand.hero_image_url || logo_url`.

---

## 2. Canonical Host Rules & Duplicate Prevention

- **Primary Custom Domain (`kidsshinebd.com`):**
  - `www.<domain>` issues permanent HTTP `308` redirect to `https://<primary_apex><path>`.
  - Canonical `<link rel="canonical">` and Open Graph `url` point to the verified primary domain.
- **Secondary Platform Subdomain (`kidsshine.educationosbd.com`):**
  - Remains independently reachable as an operational fallback, but automatically receives both HTTP response header `X-Robots-Tag: noindex, follow` and Next.js metadata `robots: { index: false, follow: true }` plus canonical pointing to `https://kidsshinebd.com/...` whenever a verified primary custom domain exists.
- **Admin Subdomain (`admin.<domain>`) & Draft Previews (`?preview_token=...`):**
  - Always `noindex, nofollow` (`is_preview` or `admin.*`) and respects optional per-tenant toggle `seo_settings.indexable === false`.

---

## 3. Structured Data & Sitemap Standards

- **Schema.org JSON-LD (`layout.tsx`):** Emits verified-facts-only `School` + `EducationalOrganization` + `BreadcrumbList` graph nodes (institution name EN/BN, verified canonical URL, logo, phone, email, postal address, social profile — never fabricating EIIN, establishment year, rankings, or statistics).
- **Dynamic Per-Tenant `sitemap.xml` & `robots.txt`:** Rewritten per host by `frontend/proxy.ts` so every institution exposes an accurate sitemap anchored strictly to its canonical origin and disallows `/dashboard/`, `/login`, `/portal`, and `?preview_token=`.
