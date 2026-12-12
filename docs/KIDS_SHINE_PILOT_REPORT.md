# Kids Shine International School — Flagship Multi-Tenant Pilot Verification Report

**Institution:** Kids Shine International School (KSIS)  
**Location:** Nazrul Avenue, Kandirpar, Cumilla, Bangladesh  
**Tenant Slug:** `kidsshine`  
**Tenant UUID:** `1dcd99ff-0c62-4a45-a6d9-a06a6b5b3b31`  
**Branch Verified:** `feat/sprint7-website-infrastructure`

---

## 1. Domain, Routing & Live Endpoint Verification (Read-Only Smoke Observed)

Live production endpoints inspected cleanly without mutating production DNS or database state:

| Hostname / Endpoint | Observed Status & Headers |
|---|---|
| `https://kidsshinebd.com` | `HTTP/2 200`, `link: <https://kidsshinebd.com/>; rel="canonical"`, `cache-control: private, no-cache, no-store, max-age=0, must-revalidate` |
| `https://www.kidsshinebd.com` | `HTTP/2 308`, `location: https://kidsshinebd.com/` |
| `https://kidsshine.educationosbd.com` | `HTTP/2 200`, `link: <https://kidsshinebd.com/>; rel="canonical"`, `x-robots-tag: noindex, follow` |
| `https://admin.kidsshinebd.com` | `HTTP/2 307`, `location: /login?tab=staff&host=admin.kidsshinebd.com` |
| `https://kidsshinebd.com/sitemap.xml` | `HTTP/2 200`, `vary: Host, X-Forwarded-Host` |
| `https://kidsshinebd.com/robots.txt` | `HTTP/2 200`, `vary: Host, X-Forwarded-Host` |

Local Sprint 7 production build (`next start -p 13000` paired with FastAPI on `:18000`) verified:
- All **19** public routes returned HTTP `200` (`/`, `/about`, `/mission-vision`, `/principal-message`, `/administration`, `/academics`, `/programs`, `/class-routine`, `/exam-schedule`, `/marks-distribution`, `/admissions`, `/fee-structure`, `/notices`, `/events`, `/gallery`, `/teachers`, `/parent-portal`, `/contact`, `/manifest.webmanifest`).
- `<head>` metadata completeness (`htmlLimitedBots: /.*/`): `<title>`, `<meta name="description">`, `<link rel="canonical">`, `<link rel="manifest">`, and `<link rel="icon">` rendered inside the first `3,936` bytes of `<head>`.
- Tenant PWA manifest (`GET /school/kidsshine/manifest.webmanifest`) served dynamically with Kids Shine name, `#173B67` navy theme, `#FAF9F5` background, and tenant media icon URLs.
- Simulated `Host: kidsshinebd.com` with `?preview_token=invalid_token` returned `HTTP/1.1 404 Not Found`, `cache-control: private, no-cache, no-store, max-age=0, must-revalidate`, and `x-robots-tag: noindex, nofollow`.
- Headless Google Chrome (`1440x900` & `390x844`) rendered homepage (`130,968` DOM chars, Kids Shine heading present) and mobile admissions form (`85,535` DOM chars, `<form` present).

---

## 2. Database & Migration Integrity

- Alembic DAG single head verified: `c2d3e4f5a6b7` (unchanged; zero destructive DDL executed against live Supabase).
- Schema drift check (`backend/scripts/schema_drift.py`) against Supabase PostgreSQL pooler: **`0 issue(s). Schema mile gache.`**.
- PostgreSQL RLS policies remain active and enforced across tenant website, domain, and storage tables.

---

## 3. External Infrastructure Prerequisites & Blockers Documented Honestly

1. **Cloudflare R2 Persistent Object Storage (`Render Environment`):**
   - Backend S3v4 `R2S3Client`, Pillow responsive variants (`thumb`, `webp`, optional `avif`), soft-delete/restore, integrity SHA-256 verification, and `backend/scripts/migrate_local_to_r2.py` are implemented and verified against `httpx.MockTransport`.
   - Live R2 uploads remain safely gated until the platform owner provisions `STORAGE_ENDPOINT_URL`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, and `STORAGE_BUCKET_NAME` on Render and verifies a live bucket connection prior to running `migrate_local_to_r2.py --execute`.
2. **Vercel Control Plane MCP Token:**
   - Calling `vercel-plugin_vercel:list_project_domains` returned `oauth2: "invalid_grant" "Refresh token is invalid."`. Reconnect Vercel OAuth in Plugins Manager before automated MCP domain/deployment inspection.
3. **Database Logical Backup Verification:**
   - Local `pg_dump` / `supabase` CLI binaries are not installed on this workstation; verify automated daily/PITR Supabase snapshots in Supabase Dashboard prior to future schema migrations.
4. **Resend Sender Identity:**
   - Preserve existing verified `educationosbd.com` transactional email setup; if Kids Shine branded `@kidsshinebd.com` From addresses are desired later, configure a dedicated verified subdomain (e.g. `mail.kidsshinebd.com`) without overwriting existing MX/SPF/DKIM records.
