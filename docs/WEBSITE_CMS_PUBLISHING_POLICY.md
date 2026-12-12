# Website CMS Publishing Policy

**Models:** `WebsiteConfig`, `WebsiteContentRevision`, `WebsiteSyncEvent`  
**Service:** `backend/app/services/website_service.py`  
**Endpoints:** `/api/v1/website/admin/*`

---

## 1. Publishing State Machine

```text
DRAFT ──▶ VALIDATION & SIGNED PREVIEW ──▶ AUTHORIZED PUBLISH ──▶ IMMUTABLE REVISION ──▶ CACHE INVALIDATION ──▶ LIVE WEBSITE
                                                                          │
                                                                          └──▶ ONE-CLICK ROLLBACK TO PREVIOUS REVISION
```

1. **Draft Isolation (`WebsiteConfig` draft JSON vs. `published_snapshot`):**
   - Edits saved via `PATCH /api/v1/website/admin/config` mutate draft fields (`brand_identity`, `home_sections`, `about_sections`, `academics_sections`, `admission_sections`, `theme_config`, `seo_settings`) without altering public live responses until published.
   - Unpublished websites return `404` from unauthenticated public endpoints.
2. **Signed Draft Preview (`POST /api/v1/website/admin/preview-token`):**
   - Issues short-lived (15-minute), HMAC-signed, tenant-scoped JWT tokens (`purpose="website_preview"`, bound to exact `tenant_id` and `slug`).
   - Raw preview flags without a valid signature are rejected (`401`/`403` -> safe `null`/not-found).
3. **Immutable Revision History & Rollback:**
   - Every publish creates an append-only `WebsiteContentRevision` snapshot storing the complete published payload, author `actor_id`, `change_summary`, and monotonic `revision_number`.
   - Administrators can inspect revision history and roll back to any historical `revision_number`, immediately creating a new forward revision + incrementing `cache_version`.
4. **Content Synchronization & Cache Invalidation:**
   - Publishing, notice updates, teacher directory toggles, and fee/exam edits increment `WebsiteConfig.cache_version` and append `WebsiteSyncEvent` outbox records (`COMPLETED` / `PENDING` / `RETRY` / `DEAD_LETTER`).
   - Administrators can also explicitly flush caches via `POST /api/v1/website/admin/cache/invalidate` or Super Admin `POST /api/v1/tenants/{id}/cache/invalidate`.
5. **Auditability:**
   - All CMS config saves, publish transitions, rollbacks, cache invalidations, and media deletes log structured entries in `AuditLog` (`GET /api/v1/website/admin/audit-logs`).
