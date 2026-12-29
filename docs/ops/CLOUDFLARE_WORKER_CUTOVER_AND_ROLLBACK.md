# P0 Cloudflare Worker Cutover & Rollback Runbook

## Preserved DNS Invariants (DO NOT MODIFY)
- Preserve all `MX`, `SPF`, `DKIM`, `DMARC`, Google Search Console TXT, and EducationOS domain verification TXT records on `kidsshinebd.com`.
- Current production DNS (`kidsshinebd.com` and `www.kidsshinebd.com`) are **DNS-only** CNAMEs to Vercel. Do NOT flip proxy status speculatively.

## Live Active Architecture (Already Deployed & Verified)
1. **Vercel Global Config (`ecfg_tighikvpei1pehfmaqgy1c3nxp7f`)** serves as the durable, globally replicated verified-domain registry (`host__kidsshinebd_com`, `host__www_kidsshinebd_com`, `host__kidsshine_educationosbd_com`) and published snapshot fallback (`site__kidsshine`).
2. `frontend/proxy.ts` + `frontend/lib/tenant-domain.ts` resolve verified custom domains from L1 memory cache → L2 Vercel Edge Config (`<50ms`, zero Render dependency) → L3 backend `/api/v1/domains/resolve` (bounded retry + circuit breaker).
3. `frontend/lib/website-api.ts` falls back to L1 stale cache → L2 Edge Config published snapshot `site__<slug>` during temporary backend/DB outages, while failing closed on 404/revoked domains.
4. `.github/workflows/keep-render-awake.yml` (PR #7) runs every 10 minutes against `/livez` as an auxiliary keep-alive mitigation.

## Optional Phase 2: Cloudflare Worker Cutover (Non-Production First)
1. Create a Cloudflare KV namespace `educationos-tenant-domains` and set its ID in `infra/cloudflare-tenant-worker/wrangler.toml`.
2. Configure `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_KV_NAMESPACE_ID`, and `CLOUDFLARE_API_TOKEN` in Render so `backend/app/services/edge_domain_registry.py` mirrors domain verifications and revocations to KV automatically.
3. Deploy the Worker to a staging `*.workers.dev` route first (`wrangler deploy --env staging`) and verify:
   - Known verified host returns HTTP 200 with `X-EducationOS-Edge-Plane: cloudflare-worker`.
   - Unknown/revoked host returns HTTP 404 (fail closed).
   - Spoofed `X-Forwarded-Host` and inbound `X-EducationOS-*` headers are ignored/stripped.
   - Public admission intake returns durable acknowledgement or retryable 503.
4. Only after staging sign-off, attach a Cloudflare Worker Route on a dedicated test subdomain before scheduling production cutover.

## Instant Rollback Procedure
- **Vercel Edge Config rollback:** Delete or patch the affected `host__*` key in `ecfg_tighikvpei1pehfmaqgy1c3nxp7f` (takes effect globally in <1s), or promote the previous Vercel deployment (`vercel rollback`).
- **Cloudflare Worker rollback (if ever cut over):** Remove the Worker Route and return `kidsshinebd.com` / `www.kidsshinebd.com` to DNS-only CNAMEs pointing to Vercel (zero DNS propagation delay when toggling proxy off).
