# EducationOS — Production Performance Remediation Report

**Branch:** `fix/production-performance-recovery`  
**Base Commit (`origin/main`):** `9c21e3b5031c4da4bc4968d8d9ab8f3f5d44d5a4`  
**Target Services:**
- Render Backend: `educationos-backend` (`srv-dc22cgc9v7es73c2sf9g`, `https://educationos-backend.onrender.com`, Free plan, Singapore, 2 Uvicorn workers)
- Vercel Frontend: `https://educationosbd.com` & `https://kidsshinebd.com`
- Database: Supabase PostgreSQL (Transaction Pooler)

---

## 1. Executive Summary
This PR resolves five production performance and reliability incidents observed across `educationos-backend`, `kidsshinebd.com`, and `educationosbd.com`:
1. **Live HTTP 500 on `GET /api/v1/public/site/academics?slug=kidsshine`**: Fixed `TypeError: optional_query() got an unexpected keyword argument 'degraded'` in `backend/app/api/endpoints/website.py`.
2. **Render `/healthz` 5-second timeout restarts & DB pool pressure**: Bounded `/healthz` and `/api/v1/health` with `SET LOCAL statement_timeout`, eliminated leaked sessions on exception, and sized PostgreSQL pool defaults for 2-worker constrained containers (`DB_POOL_SIZE=5`, `DB_MAX_OVERFLOW=10`, `DB_POOL_TIMEOUT=5`, env-overridable).
3. **`kidsshinebd.com/admissions` 3.59s SSR TTFB from redundant `fetchPublicBootstrap()` fan-out**: Added tenant-slug-scoped in-flight request deduplication (`inFlightBootstrap`) in `frontend/lib/website-api.ts` while strictly bypassing cache/dedup for preview tokens.
4. **Unbounded admissions options/quote fetches and misleading "Closed" UI on transient outages**: Introduced `frontend/lib/public-admissions-api.ts` with explicit `AbortController` timeouts (8s), unmount cancellation, bounded exponential backoff + jitter on network/5xx, concurrent deduplication, and explicit `ok / empty / timeout / unavailable / aborted` states with Retry buttons in `SchoolAdmissionsApplication.tsx` and `AdmissionFeeCalculator.tsx`.
5. **Cold-start login wake-up & cross-tenant dashboard cache hygiene**: Extended `wakeBackendIfIdle()` default wait window to 60s with elapsed-time progress & `AbortSignal` support, added tenant+workspace+user-scoped in-flight GET deduplication in `safeFetch()`, scoped `sessionStorage` dashboard metrics cache by `tenant_id + workspace_id + user_id`, and cleared it inside `clearSession()`.

---

## 2. Live Production Baseline Measurements (Captured Before Fix)
Captured against live production (`origin/main` `9c21e3b`) prior to any code changes:

| Endpoint | HTTP | DNS | TLS | TTFB | Total | Observation |
|---|---:|---:|---:|---:|---:|---|
| `GET https://educationos-backend.onrender.com/livez` | `200` | `0.078s` | `0.097s` | `0.337s` | `0.337s` | Healthy when warm |
| `GET https://educationos-backend.onrender.com/readyz` | `200` | — | — | `0.427s` | `0.427s` | Healthy when warm |
| `GET https://educationos-backend.onrender.com/healthz` | `200` | — | — | `0.398s` | `0.398s` | Unbounded DB query prior to fix |
| `GET https://educationos-backend.onrender.com/api/v1/public/site/academics?slug=kidsshine` | **`500`** | — | — | `0.768s` | `0.768s` | `Internal Server Error` (`rndr-id: 54dc45ba-087e-45a9`, `cf-ray: a73066a39e6d7d0d-DAC`) |
| `GET https://kidsshinebd.com/admissions` | `200` | `0.198s` | `0.316s` | **`3.588s`** | `4.140s` | Concurrent duplicate SSR bootstrap requests |
| `GET https://kidsshinebd.com/admissions/apply` | `200` | — | — | `0.539s` | `0.583s` | Client options/quote fetches lacked timeout/retry |
| `GET https://educationosbd.com/login` | `200` | — | — | `0.482s` | `0.484s` | Cold-start wake window was 45s |

---

## 3. Root Causes Verified in Source Code

### 3.1 Live HTTP 500 on `/api/v1/public/site/academics`
- **File:** `backend/app/api/endpoints/website.py` (`get_public_site_academics`)
- **Cause:** Passed `degraded=degraded` to `optional_query(...)` three times (grades, subjects, routines). The signature in `backend/app/core/db_utils.py` defines `failures: Optional[List[str]] = None`. Every request raised `TypeError: optional_query() got an unexpected keyword argument 'degraded'`.
- **Fix:** Updated all three calls to `failures=degraded`. Audited all other `optional_query(` callers across `backend/app/` via `git grep`; none had the defect.

### 3.2 Render `/healthz` 5-Second Probe Timeouts & Pool Sizing
- **Files:** `backend/app/main.py`, `backend/app/core/database.py`
- **Cause:** `/healthz` created a raw `SessionLocal()`, ran `SELECT 1` with no `statement_timeout`, did not close the session in a `finally` block on error, and waited up to `pool_timeout=10s`. Combined with `pool_size=10, max_overflow=20` across 2 Uvicorn workers (up to 60 connections on a 512MB Free instance), transient Supabase pooler stalls exceeded Render's 5s health check window and triggered container restarts.
- **Fix:** Switched `/healthz` and `/api/v1/health` to `with engine.connect() as conn:` with `SET LOCAL statement_timeout = 1500` (2000ms for `/api/v1/health`) and `latency_ms` reporting. Made PostgreSQL pool parameters env-configurable with safer defaults (`DB_POOL_SIZE=5`, `DB_MAX_OVERFLOW=10`, `DB_POOL_TIMEOUT=5`, `DB_CONNECT_TIMEOUT=5`).

### 3.3 SSR `fetchPublicBootstrap()` Fan-Out
- **File:** `frontend/lib/website-api.ts`
- **Cause:** `generateViewport`, `generateMetadata`, `SchoolSiteLayout`, and page components concurrently invoke `fetchPublicBootstrap(slug)`. Although an L1 TTL cache existed, there was no in-flight promise deduplication, causing 3–4 simultaneous backend round-trips on cache miss.
- **Fix:** Added `inFlightBootstrap` Map keyed by normalized `slug` for non-preview traffic, cleaned up in `finally` and `clearBootstrapSnapshotCache()`. Preview requests (`previewToken`) strictly bypass both L1 cache and in-flight deduplication.

### 3.4 Admissions Options & Fee Quote Resilience
- **Files:** `frontend/lib/public-admissions-api.ts`, `frontend/components/school-site/SchoolAdmissionsApplication.tsx`, `frontend/components/school-site/AdmissionFeeCalculator.tsx`
- **Cause:** Raw `fetch()` calls had no timeout, no `AbortController`, no retry, and converted network/5xx failures into empty arrays (showing "Online applications are currently unavailable" or hiding the fee calculator with no Retry control).
- **Fix:** Centralized resilient fetching with 8s per-attempt `AbortController` timeout, caller abort propagation, bounded retries (2 retries with exponential backoff + jitter on network/timeout/5xx only; never retries 4xx), concurrent URL deduplication, and explicit UI cards with Retry buttons distinct from genuine closed/empty admissions.

### 3.5 Login Wake-Up & Dashboard Cache Isolation
- **Files:** `frontend/lib/api-client.ts`, `frontend/app/dashboard/page.tsx`, `frontend/app/login/page.tsx`
- **Cause:** `educationos_dashboard_metrics_cache` in `sessionStorage` was unscoped by tenant/user and not purged in `clearSession()`. `safeFetch()` did not deduplicate identical concurrent GET requests. `wakeBackendIfIdle()` defaulted to 45s without `AbortSignal` support.
- **Fix:** Scoped dashboard `sessionStorage` key to `${tenantId}_${workspaceId}_${userId}`, purged it and in-flight GET cache inside `clearSession()`, added tenant/workspace/user-scoped in-flight GET deduplication in `safeFetch()`, and upgraded `wakeBackendIfIdle()` to 60s default with elapsed progress and `AbortSignal`.

---

## 4. Infrastructure & Render Plan Recommendation (No Plan Upgrade Executed)
- Current `render.yaml` deploys `educationos-backend` on `plan: free` (512MB RAM, shared 0.1 CPU, 15-minute idle spin-down, 2 Uvicorn workers).
- `.github/workflows/keep-render-awake.yml` pings `/livez` and `/api/v1/domains/resolve?hostname=kidsshinebd.com` every 10 minutes, which reduces cold starts but is constrained by GitHub Actions cron jitter and Free-tier monthly hour/RAM limits.
- **Owner Action Recommended (not auto-executed):** Upgrade `educationos-backend` to Render **Starter (\$7/month)** for always-on zero cold starts and set `healthCheckPath: /livez` (keeping `/readyz` for readiness checks) or retain `/healthz` now that it is strictly bounded under 2s.

---

## 5. Files Changed
- `backend/app/api/endpoints/website.py` — fix `failures=degraded` in `get_public_site_academics`
- `backend/app/main.py` — bounded context-managed DB checks in `/healthz` and `/api/v1/health`
- `backend/app/core/database.py` — env-configurable PostgreSQL pool defaults (`DB_POOL_SIZE`, `DB_MAX_OVERFLOW`, `DB_POOL_TIMEOUT`, `DB_CONNECT_TIMEOUT`, `DB_POOL_RECYCLE`)
- `backend/tests/test_academics_and_health_performance.py` — 4 backend regression tests
- `frontend/lib/public-admissions-api.ts` — resilient timeout/retry/dedup helper for public admissions options & quotes
- `frontend/lib/website-api.ts` — `inFlightBootstrap` SSR deduplication with preview bypass
- `frontend/lib/api-client.ts` — 60s `wakeBackendIfIdle` + `AbortSignal`, tenant-scoped `safeFetch` GET deduplication, `sessionStorage` cleanup in `clearSession()`
- `frontend/components/school-site/SchoolAdmissionsApplication.tsx` — distinct timeout/unavailable vs empty states + Retry
- `frontend/components/school-site/AdmissionFeeCalculator.tsx` — distinct timeout/unavailable vs empty states + Retry
- `frontend/app/dashboard/page.tsx` — tenant+workspace+user scoped `sessionStorage` metrics cache
- `frontend/app/login/page.tsx` — 60s wake-up window with elapsed-seconds feedback
- `frontend/tests/test_performance_recovery.test.ts` — 11 frontend resilience & isolation unit tests

---

## 6. Verification & Gate Evidence (All Executed Locally on This Branch)
- `bash backend/scripts/check.sh` → **`0 issue(s). Schema mile gache. ALL OK`**
- `cd backend && ../venv/bin/pytest -q` → **`306 passed, 32 warnings in 325.73s`**
- `./venv/bin/python backend/scripts/openapi_contract.py` → **`OK: OpenAPI contract matches recorded specification (no diff).`**
- `bash scripts/check_hardcoded_tenant.sh` → **`OK: no hardcoded tenant branding`**
- `cd frontend && npx tsc --noEmit` → **Exit 0 (clean)**
- `cd frontend && npm run test` → **`168 pass, 0 fail (41 suites)`**
- `cd frontend && npm run build` → **`Compiled successfully`, `64/64` static pages, Exit 0**

## 7. Release Status & Not Yet Verified
- **IMPLEMENTED & TESTED:** All code fixes and automated tests on branch `fix/production-performance-recovery`.
- **NOT YET DEPLOYED / NOT LIVE-VERIFIED:** Not merged to `main` and not yet deployed to Render/Vercel production. Once merged and deployed, re-run `curl` against `https://educationos-backend.onrender.com/api/v1/public/site/academics?slug=kidsshine` (expect HTTP 200) and `https://kidsshinebd.com/admissions` to confirm post-deploy latency improvements.
