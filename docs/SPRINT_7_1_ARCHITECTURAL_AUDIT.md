# Sprint 7.1 — Multi-Tenant Institutional Website Infrastructure Architectural Audit

**Repository:** `TashfinYousuf/School_OS`  
**Base Commit:** `bd6a91c39e25cd2fa4421538fe1cfb36251829ca`  
**Feature Branch:** `feat/sprint7-website-infrastructure`  
**Audit Date:** 2026-12-13  
**Flagship Pilot:** Kids Shine International School (`slug: kidsshine`, `tenant_id: 1dcd99ff-0c62-4a45-a6d9-a06a6b5b3b31`, `kidsshinebd.com`)

---

## 1. Executive Summary

Education OS currently implements a functional multi-tenant website CMS, subdomain/custom-domain resolution, PostgreSQL RLS across website/domain tables, bilingual EN/BN rendering, and Sprint 6 light institutional UI live on `kidsshinebd.com`, `www.kidsshinebd.com`, `admin.kidsshinebd.com`, and `kidsshine.educationosbd.com`.

However, deep code, schema, migration, and runtime inspection confirms **six structural blockers/gaps** that separate the current build from an enterprise multi-tenant institutional website platform (Sprint 7.2–7.13):

1. **Ephemeral Media Storage on Render (`URGENT BLOCKER`):** Live `UploadedAsset` records use `storage_provider = "local"` because Cloudflare R2 (`STORAGE_ENDPOINT_URL`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`) is unconfigured and `boto3` is absent from `backend/requirements.txt`. Previously uploaded media (`d141c827-4bc7-4e9a-a84e-2b38795ec012`) returns HTTP `404` on Render after container restarts.
2. **Incomplete Tenant Lifecycle & Destructive FK Cascades:** `Tenant` lacks explicit `lifecycle_status` (`Provisioning`..`Permanently Deleted`), `institution_type`, and retention fields; `LifecycleService.get_tenant_dependencies` and `delete_tenant_permanent` ignore website/domain/media tables; `tenant_domains.tenant_id` uses `ON DELETE CASCADE`, risking immediate domain destruction on tenant deletion; no tenant data/website export or restore workflow exists.
3. **Slug & Legacy Domain Security Gap in Public Resolution:** `resolve_public_site_tenant()` (`backend/app/services/website_service.py#L609-L657`) does not filter `Tenant.is_active` / `Tenant.deleted_at` on slug lookups and falls back to unverified `Tenant.domain` matching on hostname lookups.
4. **Partial School Brand Independence:** Schools cannot yet configure per-tenant favicon, apple-touch-icon, or web manifest independently of Education OS `/icons/*`, nor independent header navigation / footer links / Search Console verification token via typed CMS contracts.
5. **Sequential SSR Fetching & Missing Edge Caching for Public Pages:** All 18 `/school/[slug]/*` pages use `force-dynamic` and uncached `fetchPublicBootstrap()` without `React.cache(...)`, causing 3–4 sequential Render API round trips per SSR load (~`3.51s` TTFB observed on `kidsshinebd.com/`), plus late streaming `<meta name="description">` in raw initial SSR HTML.
6. **Platform Control Plane Gaps:** `/dashboard/platform` tracks subscriptions and manual payment claims only — no Website Registry, Domain/SSL Fleet Monitor, Storage Usage, Cache Invalidation, Lifecycle Restore/Export, or Observability panel.

---

## 2. Architecture Dependency Map

```text
Layer C: Hosting, Domain, Storage & Cache Infrastructure
  ├─ Edge / DNS (Cloudflare DNS Only -> Vercel Next.js 16 `proxy.ts`)
  │    └─ Resolves host via GET /api/v1/domains/resolve -> headers (tenant/slug/canonical/noindex)
  ├─ Object Storage (`StorageService` -> Local fallback currently active; R2 S3-compatible partial)
  │    └─ `uploaded_assets` (tenant_id, storage_key, sha256_checksum, is_public)
  └─ Cache & Delivery (`cache_version` + `ETag` in backend; `force-dynamic` uncached on frontend)
         │
         ▼
Layer B: Website Content, SEO & Publishing Engine
  ├─ `WebsiteConfig` (working draft + `published_snapshot` + `workflow_status` + `scheduled_publish_at`)
  ├─ `WebsiteContentRevision` (immutable snapshots + rollback)
  ├─ `WebsiteSyncEvent` (transactional outbox -> `reconcile_tenant_sync`)
  ├─ Normalized Domain Content (`WebsiteFeeStructure`, `SchoolEvent`, `MarksDistribution`,
  │   `WebsiteExamSchedule`, `WebsiteLeadershipMember`, `WebsiteGalleryAlbum/Item`, `AdmissionLead`)
  └─ Frontend SSR Renderer (`app/school/[slug]/layout.tsx` + 18 subpages + `school-metadata.ts`)
         │
         ▼
Layer A: Tenant Identity, Ownership & Lifecycle
  ├─ `Tenant` (tenants: id, school_name, domain, is_active, deleted_at)
  ├─ `SchoolProfile` (duplicate legacy profile metadata)
  ├─ `TenantDomain` (domain, subdomain_slug, domain_type, is_primary, verification_*, ssl_status, status)
  ├─ `InstitutionSubscription` (plan_tier, billing_cycle, subscription_status, grace_period_until)
  └─ `LifecycleService` + `tenants.py` + PostgreSQL Native RLS (`app.current_tenant_id`)
```

---

## 3. Component-by-Component Forensic Findings

### 3.1 Existing Reusable Components (Verified Working)
- **Hostname Routing & Canonicalization:** `frontend/proxy.ts`, `frontend/lib/tenant-domain.ts`, `backend/app/services/domain_service.py` — normalized hostname checks, open-redirect blocking, `www -> apex` `308`, `admin.* -> /login` `307`, `X-Robots-Tag: noindex, follow` on platform subdomains, dynamic CORS allowlist (`get_active_verified_custom_domains()`).
- **Website Publishing State Machine:** `WebsiteConfig` draft vs `published_snapshot`, signed tenant-scoped preview tokens (`website_preview` JWT type in `website_service.py`), `WebsiteContentRevision` rollback, `WebsiteSyncEvent` outbox, and normalized academic/gallery/leadership tables.
- **PostgreSQL Native RLS:** Enabled and forced (`ENABLE` + `FORCE ROW LEVEL SECURITY`) on `tenant_domains`, `uploaded_assets`, `website_configs`, `website_content_revisions`, `website_gallery_albums`, `website_gallery_items`, `admission_leads`, `website_sync_events`, `website_fee_structures`, `school_events`, `marks_distributions`, `website_exam_schedules`, and `website_leadership_members`.
- **Resend Email Infrastructure:** `send.educationosbd.com` SPF/MX/DKIM live in DNS (`feedback.forge.rmta.net`); `backend/app/services/email_providers.py` enforces header-injection checks and verified sender domain validation.
- **Database Migration Head:** Single clean Alembic head `c2d3e4f5a6b7`, verified zero schema drift (`alembic check`).

### 3.2 Data Integrity & Deletion Risks
| ID | Finding | Affected Code / Schema | Risk / Impact |
|---|---|---|---|
| **DI-1** | `Tenant` lacks `lifecycle_status` (`Provisioning`, `Active`, `Past Due`, `Suspended`, `Archived`, `Restored`, `Offboarding`, `Permanently Deleted`), `institution_type`, and grace-period timestamps | `backend/app/models/tenant.py#L8-L25` | Archival vs suspension vs offboarding states are collapsed into `is_active` + `InstitutionSubscription.subscription_status`. |
| **DI-2** | `LifecycleService` ignores website, domain, and media tables; `tenant_domains.tenant_id` has `ondelete="CASCADE"` | `backend/app/services/lifecycle.py#L291-L458`, `backend/app/models/domain.py#L44-L48` | Permanent tenant deletion fails or cascades unexpectedly onto domain mappings; storage objects are orphaned in local/R2 storage. |
| **DI-3** | Ephemeral local file storage active on Render; no `variants`, `deleted_at`, signed upload URLs, or local-to-R2 migrator | `backend/app/services/storage_service.py`, `backend/app/models/storage.py` | Public logos (`d141c827-...`) and gallery uploads disappear when Render containers restart or redeploy. |
| **DI-4** | Brand profile duplicated between `SchoolProfile` and `WebsiteConfig.brand_identity` | `backend/app/models/tenant.py#L93-L106`, `backend/app/models/website.py#L53` | Potential drift between institutional ERP name/phone/address and public website metadata. |

### 3.3 Security & Tenant Isolation Risks
| ID | Finding | Affected Code | Remediation |
|---|---|---|---|
| **SEC-1** | `resolve_public_site_tenant()` resolves `WebsiteConfig.slug` without verifying `Tenant.is_active` / `Tenant.deleted_at` | `backend/app/services/website_service.py#L609-L628` | Join `Tenant` and enforce active/non-archived status on public resolution (unless authorized admin/owner export). |
| **SEC-2** | Hostname fallback matches legacy `Tenant.domain` bypassing `TenantDomain` ownership verification | `backend/app/services/website_service.py#L645-L657` | Remove unverified `Tenant.domain` public website resolution fallback; require verified `TenantDomain` rows. |
| **SEC-3** | `uploaded_assets` has `public_select_uploaded_assets` RLS (`USING (is_public = TRUE)`) without `deleted_at IS NULL` check | `backend/alembic/versions/f8a9b0c1d2e3_storage_auth_security_and_outbox.py#L179-L182` | Add `lifecycle_status` / `deleted_at` column and update RLS + query filters before enabling soft-delete on media. |
| **SEC-4** | `extend_existing=True` still present on 6 core models (`Tenant`, `Role`, `User`, `SchoolProfile`, `TenantDomain`, `InstitutionSubscription`, `UploadedAsset`) | `backend/app/models/{tenant,domain,subscription,storage}.py` | Audit callers and avoid adding any new `extend_existing=True` tables (`AGENTS.md` §2). |

### 3.4 Performance Bottlenecks
| ID | Bottleneck | Observed Measurement | Remediation |
|---|---|---|---|
| **PERF-1** | `fetchPublicBootstrap` / `fetchPublicBootstrapForMetadata` not wrapped in React `cache()`, triggering 3–4 duplicate Render HTTP calls per SSR request | `kidsshinebd.com/` TTFB `3.51s` vs backend bootstrap TTFB `0.91s` | Deduplicate per-request fetches with `React.cache(...)` + tenant-revision-keyed Next.js caching (`public, s-maxage=60, stale-while-revalidate=300` ONLY for non-preview published responses). |
| **PERF-2** | Dynamic `generateMetadata` in `SchoolSiteLayout` streams `meta[name="description"]` at byte `127,641` (after `</head>` at byte `1,330`) | Desktop Lighthouse SEO `83` (`meta-description` audit failed) | Configure `htmlLimitedBots` in `frontend/next.config.ts` / consolidate head metadata blocking for crawlers & Lighthouse while keeping `robots.txt` valid. |
| **PERF-3** | `media/{asset_id}` redirects/proxies raw bytes synchronously through FastAPI (`render.yaml` free tier) without WebP/AVIF or thumbnail variants | Render free-tier cold wake 15–90s + single unresized JPEG | Add Cloudflare R2 persistent object storage + Pillow WebP/AVIF/thumbnail variant generation + direct R2 public CDN or signed URL delivery. |

### 3.5 Business Logic & Product Gaps
- **Independent Branding (7.2):** Missing per-tenant `favicon_url`, `apple_touch_icon_url`, `og_image_url`, `institution_type`, configurable header nav items, and footer disclosures decoupled from Education OS static `/icons/*`.
- **Domain & SSL Lifecycle (7.7):** Missing explicit `domain_expires_at`, `ssl_expires_at`, `ssl_issuer`, `service_model` (`byod` vs `managed`), `released_at`, live HTTPS probe, expiry warnings, and `release_domain` workflow.
- **Control Plane & Tenant Dashboards (7.3, 7.10, 7.11):** `/dashboard/platform` lacks cross-tenant Website Registry, SSL/Domain monitor, Storage quota/usage, Cache flush, Tenant Export/Restore/Offboarding UI, and Observability metrics; `/dashboard/website` lacks Favicon/Social Preview editor, Analytics/SEO Search Console verification UI, and Cache/SSL health cards.

---

## 4. Dependency-Based Execution Roadmap (Sprint 7.2 – 7.13)

1. **Sub-Sprint A — Database Schema, RLS & Tenant Security Hardening (7.4 Foundation + SEC-1..3 + 7.2 Identity Schema):**
   - Additive backward-compatible Alembic migration (`Tenant` lifecycle + `institution_type`, `TenantDomain` SSL/expiry/service_model/release metadata, `UploadedAsset` lifecycle/deleted_at/variants/dimensions, RLS policy updates).
   - Security fixes in `website_service.py` + `Tenant` lifecycle state machine (`LifecycleService`: Provisioning -> Active -> Past Due -> Suspended -> Archived -> Restored -> Offboarding -> Permanently Deleted), tenant JSON/website export, domain release, and foreign-key preservation tests.
2. **Sub-Sprint B — Persistent R2 Storage & Media Pipeline (7.6 — Urgent Blocker):**
   - Zero-dependency S3v4 R2 client (`httpx` + `boto3`-optional), signed upload/download URLs, Pillow WebP/AVIF & thumbnail variants, soft-delete + orphan reconciliation, and idempotent local-to-R2 backfill command.
3. **Sub-Sprint C — Independent School Identity, Performance/Caching & SEO (7.2, 7.5, 7.8, 7.9):**
   - Per-tenant favicon/apple-touch-icon/manifest route `/school/[slug]/manifest.webmanifest`, independent nav/footer schema, `React.cache(...)` request dedup, tenant+revision cache headers (`no-store` for previews/dashboard/auth), Google Search Console meta tag, and Next.js head metadata tuning.
4. **Sub-Sprint D — Control Plane, Domain/SSL Monitoring & Observability (7.3, 7.7, 7.10, 7.11):**
   - Platform Website Registry + Domain/SSL monitor + Cache/Backup drill endpoints & Superadmin UI; School Admin Branding/SEO/SSL/Analytics UI enhancements.
5. **Sub-Sprint E — Multi-Tenant Red-Team Tests, Kids Shine Pilot UAT & Complete Documentation (7.12, 7.13, Section 17):**
   - 2-tenant isolation, host-header spoof, cache poisoning, export/restore/release/deletion tests, all 11 documentation files in `docs/`, PR workflow review, and verified live UAT on `kidsshinebd.com`.
