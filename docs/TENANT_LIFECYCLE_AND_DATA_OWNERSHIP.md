# Tenant Lifecycle & Institutional Data Ownership

**Backend Service:** `backend/app/services/lifecycle.py` (`LifecycleService`)  
**API Endpoints:** `/api/v1/tenants/*` (`POST /{id}/lifecycle`, `POST /{id}/restore`, `POST /{id}/offboard`, `GET /{id}/export`, `DELETE /{id}/website`, `DELETE /{id}`)

---

## 1. Non-Destructive Lifecycle Guarantee

Education OS strictly separates:
- **User Account Removal** from Tenant Survival
- **Subscription Cancellation / Suspension** from Website / Media Destruction
- **Tenant Archival / Offboarding** from Permanent Erasure
- **Website Deletion (`DELETE /api/v1/tenants/{id}/website?confirmed=true`)** from Core Academic ERP Deletion (`DELETE /api/v1/tenants/{id}?permanent=true&confirmed=true`)

---

## 2. Canonical 8 Tenant States (`TENANT_LIFECYCLE_STATES`)

1. `PROVISIONING` — Initial setup prior to go-live; public website stays private/blocked.
2. `ACTIVE` — Normal operational tenant; public website, portals, and CMS enabled.
3. `PAST_DUE` — Grace billing period; tenant remains active while billing alerts surface.
4. `SUSPENDED` — Public portal and public website resolution blocked immediately; all content, domains, and media preserved for instant reactivation.
5. `ARCHIVED` — `Tenant.is_active=False`, `deleted_at` stamped, users deactivated, domains & website hidden publicly; zero database rows destroyed.
6. `RESTORED` — Reactivates an `ARCHIVED` or `OFFBOARDING` tenant back to `ACTIVE` with user logins re-enabled.
7. `OFFBOARDING` — Enters configurable retention window (default 90 days) for export & offboarding sign-off.
8. `PERMANENTLY_DELETED` — Terminal state reachable only through explicit confirmation (`confirmed=True`) with full audit trail.

---

## 3. Data Export, Retention & Separate Website Deletion

- **Portable Export (`GET /api/v1/tenants/{id}/export?scope=all|website`):**
  - Exports school profile, domain inventory, website configuration, immutable revisions, notices, events, gallery albums, fee/exam/marks tables, admission leads, and uploaded asset manifests as structured JSON.
- **Website-Only Deletion (`DELETE /api/v1/tenants/{id}/website?confirmed=true`):**
  - Safely releases/detaches website configuration, revisions, gallery items, and website sync events while leaving students, guardians, enrollments, invoices, and attendance untouched.
- **Permanent Tenant Erasure Guardrails:**
  - `delete_tenant_permanent()` refuses unconfirmed calls (`confirmed=False`) and prevents foreign-key cascade surprises via dependency inventory checks (`get_tenant_dependencies()`).
  - Every lifecycle transition records an `AuditLog` entry (`tenant.lifecycle_transition`, `tenant.restored`, `tenant.exported`, `website.permanently_deleted`, `tenant.permanently_deleted`).
