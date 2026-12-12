# Education OS — Multi-Tenant Institutional Infrastructure Architecture

**Status:** Sprint 7 Implementation Baseline  
**Branch:** `feat/sprint7-website-infrastructure`  
**Primary Pilot:** Kids Shine International School (`slug: kidsshine`, `kidsshinebd.com`)

---

## 1. Architectural Separation Principle

Education OS operates as the multi-tenant digital infrastructure and SaaS control plane, while each educational institution retains an independent brand, domain identity, published content history, and media catalog:

1. **Education OS Platform Control Plane (`/dashboard/platform`):**
   - Managed exclusively by platform `superadmin` users.
   - Owns cross-tenant registries (`GET /api/v1/tenants/website-registry`), operational observability (`GET /api/v1/tenants/observability/websites`), subscription reconciliation, and lifecycle governance (`ACTIVE`, `PROVISIONING`, `PAST_DUE`, `SUSPENDED`, `ARCHIVED`, `RESTORED`, `OFFBOARDING`, `PERMANENTLY_DELETED`).
2. **Tenant Identity & Institutional Configuration (`Tenant`, `SchoolProfile`, `WebsiteConfig`):**
   - Stores independent `institution_type` (`school`, `college`, `university`, `coaching_institute`, `training_institution`), `school_name`, `school_name_bn`, `logo_url`, `favicon_url`, `apple_touch_icon_url`, `social_thumbnail_url`, `default_language`, theme colors, typography, and structured section data.
   - Shared across ERP modules and public pages without maintaining duplicate website copies.
3. **Domain & Edge Resolution Layer (`TenantDomain`, `frontend/proxy.ts`, `frontend/lib/tenant-domain.ts`):**
   - Resolves inbound `Host` / `X-Forwarded-Host` headers via `GET /api/v1/public/site/resolve-domain` to map custom apex domains, `www` aliases, `admin.*` entrypoints, and `<slug>.educationosbd.com` subdomains to active, non-deleted tenants.
4. **Content, Publishing & Object Storage Layer (`WebsiteConfig`, `WebsiteContentRevision`, `UploadedAsset`):**
   - Separates draft edits from immutable published revisions (`WebsiteContentRevision`), queues transactional cache sync events (`WebsiteSyncEvent`), and stores media with tenant-scoped object keys (`tenant/<tenant_id>/<category>/<asset_id>/<filename>`).

---

## 2. Control Plane vs. Data Plane Request Flow

1. Visitor requests `https://kidsshinebd.com/admissions` (or `https://kidsshine.educationosbd.com/admissions`).
2. Next.js 16 `frontend/proxy.ts` normalizes the hostname and queries `/api/v1/public/site/resolve-domain`.
3. Backend `resolve_public_site_tenant()` validates:
   - `Tenant.is_active == True` and `Tenant.deleted_at IS NULL`
   - `InstitutionSubscription.subscription_status` is not in `("ARCHIVED", "OFFBOARDING", "PERMANENTLY_DELETED")`
   - `TenantDomain` row is verified and not released (no fallback to unverified `Tenant.domain` column).
4. `evaluateDomainRoutingDecision()` applies canonical `308` redirects (e.g., `www` -> apex), routes `admin.<domain>` `/` -> `/login?tab=staff`, attaches non-authorizing `x-educationos-*` headers, sets `Vary: Host, X-Forwarded-Host`, and rewrites internally to `/school/<slug>/...`.
5. Next.js Server Components call `React.cache`-deduplicated fetch helpers in `frontend/lib/website-api.ts` against FastAPI `/api/v1/public/site/*` endpoints.

---

## 3. Repository Component Inventory

- **Backend Models:** `app/models/tenant.py`, `app/models/domain.py`, `app/models/website.py`, `app/models/storage.py`, `app/models/subscription.py`
- **Backend Services:** `app/services/website_service.py`, `app/services/domain_service.py`, `app/services/lifecycle.py`, `app/services/storage_service.py`, `app/services/institution.py`
- **Backend API Routers:** `app/api/endpoints/website.py`, `app/api/endpoints/domains.py`, `app/api/endpoints/tenants.py`, `app/api/endpoints/billing.py`
- **Frontend Core:** `frontend/proxy.ts`, `frontend/lib/tenant-domain.ts`, `frontend/lib/website-api.ts`, `frontend/lib/school-metadata.ts`
- **Frontend Portals:** `frontend/app/school/[slug]/...`, `frontend/app/dashboard/website/page.tsx`, `frontend/app/dashboard/platform/page.tsx`, `frontend/components/website-admin/WebsiteDomainsPanel.tsx`
