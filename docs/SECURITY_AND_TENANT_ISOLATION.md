# Security & Multi-Tenant Isolation Policy

**Modules:** `backend/app/services/website_service.py`, `backend/app/services/domain_service.py`, `backend/app/services/storage_service.py`, `backend/app/api/endpoints/{tenants,domains,website}.py`, `frontend/proxy.ts`

---

## 1. Hostname Resolution & Proxy Trust Model

1. Inbound requests carry `Host` / `X-Forwarded-Host` normalized via `normalizeRequestHostname()`.
2. `frontend/proxy.ts` resolves custom hostnames strictly through backend `GET /api/v1/public/site/resolve-domain`.
3. Proxy headers (`x-educationos-tenant-id`, `x-educationos-website-slug`) are strictly **public presentation hints** — backend admin, domain, billing, and storage endpoints NEVER trust client-supplied `X-Tenant-ID` without authenticating JWT claims (`get_current_tenant_id`, `require_roles`) or verified superadmin privileges.
4. `resolve_public_site_tenant()` **only** matches verified, non-released `TenantDomain` records (and valid active slugs) belonging to `Tenant.is_active == True`, `Tenant.deleted_at IS NULL`, and non-archived/non-offboarding subscriptions. Unverified legacy `Tenant.domain` column fallback was removed cleanly to block hostname spoofing.
5. `isValidCanonicalRedirectTarget()` prevents open redirects by rejecting hostnames containing slashes, `@`, whitespace, or invalid DNS labels.

---

## 2. Database & PostgreSQL Row-Level Security (RLS)

- All website, domain, and storage tables (`website_configs`, `website_content_revisions`, `website_gallery_albums`, `website_gallery_items`, `admission_leads`, `website_sync_events`, `website_fee_structures`, `school_events`, `marks_distributions`, `website_exam_schedules`, `website_leadership_members`, `tenant_domains`, `uploaded_assets`) carry `tenant_id` scoping and RLS policies (`alembic/versions/{f8a9b0c1d2e3,a9b0c1d2e3f4,c2d3e4f5a6b7}*`).
- Application queries enforce `tenant_id` predicates on every query, preventing cross-tenant IDOR even on admin routes.

---

## 3. Role Separation & Secret Hygiene

| Boundary | Enforcement |
|---|---|
| Platform Registry / Lifecycle / Observability / Exports | Strictly `require_roles(["superadmin"])` (`403` for school admins/users) |
| School Website CMS / Domains / Media | Scoped to authenticated tenant via `get_current_tenant_id` + `require_roles(["admin", "superadmin", "content_manager"])` |
| Private Student / Admission Lead Data | Never returned by `/api/v1/public/site/*`; CSV export gated by role |
| Verification Secrets & Signing Keys | Masked (`••••••`) in domain UI; R2 `STORAGE_SECRET_ACCESS_KEY` never serialized to client bundles or signed URL query strings |
| Draft Preview Access | Requires cryptographic 15-minute signed JWT (`purpose="website_preview"`) matching exact tenant slug |
| Public Upload Abuse | Magic-byte validation + extension/MIME check + size limits + SHA-256 verification |
