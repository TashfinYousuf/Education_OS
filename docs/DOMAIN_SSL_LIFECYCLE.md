# Domain & SSL Lifecycle Policy

**Backend Services:** `backend/app/services/domain_service.py`, `backend/app/api/endpoints/domains.py`  
**Frontend Logic:** `frontend/lib/tenant-domain.ts`, `frontend/proxy.ts`, `frontend/components/website-admin/WebsiteDomainsPanel.tsx`

---

## 1. Domain Service Models & Ownership

Each `TenantDomain` row supports:
- **`platform_subdomain` (`managed`):** Permanent `<slug>.educationosbd.com` address. Remains active independently of custom domain attachment or release. Protected against reserved names (`RESERVED_SUBDOMAINS`).
- **`custom_domain` (`byod`):** Institution-owned apex, `www`, or `admin` hostname (e.g., `kidsshinebd.com`, `www.kidsshinebd.com`, `admin.kidsshinebd.com`).

---

## 2. Canonical 12-State Lifecycle (`compute_domain_lifecycle_state`)

| State | Condition |
|---|---|
| `not_configured` | No domain record configured |
| `released` | Domain safely released (`status == "released"`) back from tenant binding |
| `suspended` | Tenant or domain administratively suspended |
| `failed` | DNS or SSL hard failure (`status == "failed"`) |
| `ownership_pending` | Custom domain awaiting initial DNS TXT verification check |
| `misconfigured` | Verification failed or expired with recorded `last_error` |
| `dns_pending` | TXT record pending initial propagation |
| `dns_verified` | TXT ownership confirmed; awaiting CNAME/A target pointing |
| `hosting_pending` | DNS verified and routed, host provisioning incomplete |
| `ssl_provisioning` | Domain active while TLS issuance is in progress (`ssl_status` in `pending`/`provisioning`) |
| `ssl_expiring` | Live certificate inspection detects `<= 21` days until `not_after` (`expiring_soon`) |
| `active` / `ssl_active` | Domain verified, routed, and serving valid HTTPS certificate |

---

## 3. Ownership Verification, TLS Health & Canonicalization

1. **TXT Ownership Verification (`POST /api/v1/domains/{id}/verify`):**
   - Queries DNS TXT records (`_educationos-verify.<domain>` and apex `<domain>`) for the high-entropy per-domain verification token (`TenantDomain.verification_token`). Tokens are never leaked in unauthenticated public APIs.
2. **Live TLS Inspection (`GET /api/v1/domains/{id}/health`):**
   - `inspect_live_tls_certificate()` establishes a verified TLS handshake on port `443`, inspecting subject CN, issuer, expiry (`not_after`), and `days_remaining`, flagging certificates within 21 days as `ssl_expiring`.
3. **Canonical Routing (`evaluateDomainRoutingDecision`):**
   - `www.<apex>` redirects `308` to verified primary `<apex>` only when `should_redirect` and hostname validation pass.
   - Platform subdomains remain online while receiving `Link: <https://canonicalHost/...>; rel="canonical"` and `X-Robots-Tag: noindex, follow` when a custom primary domain is active.
   - `admin.<domain>` routes `/` -> `/login?tab=staff`.
   - Unknown or unverified hosts rewrite to `/domain-not-found` with HTTP `404` and `Cache-Control: no-store`.
4. **Non-Destructive Release (`POST /api/v1/domains/{id}/release`):**
   - Detaches custom domain routing (`status="released"`, `is_primary=False`) while preserving all `WebsiteConfig` revisions, pages, notices, and uploaded media on the tenant's permanent platform subdomain.
