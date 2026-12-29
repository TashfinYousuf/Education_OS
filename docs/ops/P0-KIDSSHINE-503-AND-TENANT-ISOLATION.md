# P0 Incident: Kids Shine availability and tenant isolation

## Verified facts (2026-12-28)
- Render service `educationos-backend` (`srv-dc22cgc9v7es73c2sf9g`) is on the Free plan, one instance, Singapore region, health check `/healthz`.
- Current Render live deployment at inspection: `9effb2ffc29e682772e005be04ec5172e275a92f`.
- Cloudflare DNS zone `kidsshinebd.com` has apex and `www` CNAMEs to Vercel; records are DNS-only. Existing mail and Google verification TXT records must be preserved.
- `frontend/lib/tenant-domain.ts` stores positive domain mappings in an in-memory Map (60-second fresh TTL, 30-minute stale fallback).
- `frontend/proxy.ts` calls `/api/v1/domains/resolve` on cache miss, waits up to 6 seconds and retries transient 5xx twice. If no warm cache exists and the backend is unavailable, custom domains receive HTTP 503.
- The backend resolve endpoint queries the TenantDomain registry and WebsiteConfig.
- A GitHub Actions mitigation was added in PR #7 on branch `fix/render-free-tier-keepalive`; it is not a permanent availability guarantee.
- Render log queries for the reported window returned no matching 503/app error rows. This does not prove there were no failures at Vercel/edge.

## Immediate P0 work — do not stop at the keep-alive workflow

1. Reproduce the failure against both `https://kidsshinebd.com` and `https://www.kidsshinebd.com`, including Facebook/Messenger in-app browser. Capture status, headers, redirect chain, `x-vercel-id`, `x-request-id`, timing, and response body.
2. Add structured, privacy-safe telemetry to the frontend resolver: cache hit/miss/stale-hit, upstream status, timeout, attempt count, total latency, request ID, hostname hash or normalized hostname (no user data). Emit metrics/counters and sample logs.
3. Inspect the exact live deployment source and prove which 503 component produced the screenshot. Do not infer Render is the only cause.
4. Fix resolver behavior. A previously verified and active custom-domain mapping must not require a live Render request on every new Vercel runtime. Use a durable, strongly scoped mapping store / edge cache, not only process memory. Suitable design: Cloudflare Worker + Workers KV (or another durable edge mapping store) with strict host-to-tenant records, versioning, bounded TTL, and revocation invalidation. A cache record is trusted only if it was created from an authoritative verified mapping. Do not accept arbitrary client-provided tenant IDs.
5. Keep public website delivery independent of the EducationOS control-plane/backend where feasible. Prefer publishing a tenant-scoped static snapshot to R2/Cloudflare Pages and serving it through an edge Worker on the tenant's own hostname. The Worker must only serve the exact tenant snapshot associated with the verified hostname. No fallback to Kids Shine for unknown hosts. No cross-tenant fallback.
6. If full edge/static delivery cannot be completed immediately, first implement durable verified-domain mapping and stale-if-error behavior with a carefully defined revocation window. Unknown, pending, revoked and never-verified domains must fail closed. Temporary DB/backend outage must not invalidate a still-trusted verified mapping.
7. The custom-domain public path must not wait on billing, dashboard, AI, analytics, admin, email or other unrelated backend subsystems.
8. Separate the tenant's public delivery plane from the EducationOS control plane. A platform backend outage, compromised platform dashboard, billing failure or AI failure must not grant access to another tenant or take down an already published tenant website.
9. Treat public admission submission separately: provide a durable, idempotent, tenant-scoped intake path with abuse/rate limits and spam protection. If backend is asleep, queue the lead securely for later delivery or return a clear retryable state; never silently lose submissions or claim success without durable acknowledgement.
10. Verify cache invalidation and revocation. If a domain is explicitly revoked or transferred, stale mapping must stop serving it within a documented short security window. Do not preserve stale cache indefinitely.

## Render Free keep-alive mitigation

- Review PR #7 workflow. It calls `/livez` every 10 minutes and performs a read-only hostname resolver check. Merge only after workflow syntax and endpoint semantics are tested.
- Ensure `/livez` performs no database, Supabase, DNS, storage, email or external network calls. It must return a minimal 200 response while the process is alive.
- The workflow is a temporary mitigation only. GitHub scheduled jobs may be delayed/disabled and Render Free limits apply. Do not call this a 24/7 uptime guarantee.
- Do not use database-backed `/healthz` as the keep-alive endpoint; it adds unnecessary DB load and conflates liveness with readiness.
- Calculate the monthly free instance-hour budget. One always-on instance consumes approximately 730 hours in a 30-day month, close to the 750-hour allowance; account for all services in the workspace.
- Keep bounded retry and failure alerting. Never add secrets to workflow logs.

## Hard tenant isolation and security requirements

- Hostname selects a public branding/content namespace only; it never authorizes authenticated data access.
- Enforce JWT/RBAC/RLS independently on every private API.
- Strip/overwrite untrusted inbound `x-educationos-*` headers at the trusted edge before setting authoritative values.
- Validate Host and forwarded-host against the platform/edge's trusted proxy contract. Never trust arbitrary forwarded-host input.
- Edge mapping values must include immutable tenant ID, verified domain ID, status, canonical host, content snapshot version, and revocation/version marker.
- Cache keys must include normalized full hostname and mapping version; never use slug-only keys.
- No shared mutable tenant cache objects. No tenant identity inferred from path/query/body for public custom-domain routing.
- Fail closed for unknown/unverified/revoked domains.
- Ensure a compromised platform admin UI cannot rewrite edge mappings without a separate privileged, audited domain-management path and re-verification.
- Protect Worker secrets and KV writes; least-privilege credentials; audit all mapping changes.
- Test Tenant A hostname against Tenant B content, spoofed Host/forwarded-host, cache poisoning, stale revocation, path traversal, and concurrent cache refresh.
- Separate tenant data plane and platform control plane; no tenant should share credentials or storage namespace with another.

## DNS / Cloudflare safety

- Cloudflare zone exists and current apex/www CNAMEs point to Vercel. Do not modify DNS as a speculative fix.
- Preserve all MX, SPF, DKIM, DMARC, Google Search Console and EducationOS challenge TXT records.
- Before enabling Cloudflare proxy or Worker custom hostname routing, document exact record changes, TLS mode, origin validation, rollback plan, and test using a non-production hostname first.
- Do not route tenant traffic to a shared origin that trusts arbitrary Host headers.
- Do not change DNS until the Worker/static origin has passed tenant-isolation and end-to-end admission tests.

## Acceptance tests / release gates

- Run 100+ repeated cold/warm requests against apex and www; no visitor-facing "Institution Portal Starting Up" 503 for a verified active tenant.
- Simulate Render asleep/unreachable, database timeout, Vercel cold runtime, KV unavailable, cache expiry, deployment restart, and stale revocation.
- In every temporary control-plane outage, previously published public tenant content remains available from the trusted edge snapshot/mapping.
- Unknown/unverified/revoked hostname never renders a tenant site.
- Tenant A never receives Tenant B logo, metadata, page content, admission data or assets.
- Social crawlers receive tenant-specific HTML metadata and Open Graph image without JS or authentication.
- Online admission intake acknowledges only after durable, idempotent storage and can be reconciled to the tenant backend.
- Run mobile browser and Facebook/Messenger in-app browser tests.
- Provide production evidence: timestamps, status codes, headers/request IDs, screenshots, test output, deployment IDs and rollback procedure.

## Deployment discipline
- Work on a feature branch and PR. Do not write directly to main.
- No speculative DNS edits, destructive DB changes, or tenant data mutations.
- Run frontend tests, backend tests, typecheck, lint, build, security scans and migration checks.
- Deploy only after CI and security review pass.
- Report statuses separately: IMPLEMENTED, TESTED, MERGED, DEPLOYED, LIVE VERIFIED.
- If the durable edge data plane requires Cloudflare configuration or owner approval, prepare exact changes and safe rollback, then request only that approval. Do not claim completion before live tests.
