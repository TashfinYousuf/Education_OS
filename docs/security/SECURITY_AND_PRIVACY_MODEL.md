# EducationOS — Security & Privacy Model

**Version:** 1.0 · **Reviewed:** 2026-12-31  
**Classification:** Internal engineering and institutional assurance reference.

## 1. Security objectives

Protect student, guardian, staff, academic, financial and institutional data from unauthorized access, cross-tenant disclosure, tampering, loss and misuse. Security is a system property: identity, API authorization, tenant context, database policy, storage access, browser behavior, logging and operational controls must work together.

## 2. Data classification

| Class | Examples | Handling baseline |
|---|---|---|
| Public institutional content | Published notices, public contact details, approved website copy | Public read only after tenant/domain resolution |
| Internal institutional | Staff directory fields, internal notices, academic operations | Authenticated, role-scoped access |
| Confidential education records | Student profiles, attendance, results, guardian relationships | Tenant-scoped, least-privilege access; avoid public caching |
| Financial | Fee ledger, payment references, receipts, billing records | Restricted finance permissions, audit and reconciliation |
| Authentication secrets | Password hashes, tokens, MFA/recovery material, provider secrets | Never log or expose; secure secret store and rotation |

Avoid placing student/guardian PII, admission evidence, credentials or payment proof in public repositories, issue comments, screenshots or AI prompts unless specifically authorized and minimized.

## 3. Identity and session controls

Source evidence:
- JWT access and refresh token utilities in `backend/app/core/security.py`.
- Staff, platform, guardian and student login flows in `backend/app/api/endpoints/auth.py`.
- Password hashing uses bcrypt through Passlib.
- Settings define a 60-minute access-token lifetime and seven-day refresh-token lifetime; actual runtime values may be overridden by environment.
- Token revocation records and session persistence are implemented in the auth/security model. The in-memory revocation cache is an optimization, not the sole durable source.

Required operational controls:
- Use strong, unique production secrets; never commit `.env` or provider keys.
- Enforce HTTPS and secure cookie/session settings in production.
- Keep refresh-token rotation, revocation and logout behavior covered by tests.
- Apply rate limiting and abuse monitoring to login, OTP and public form routes.
- Do not claim MFA is universally enforced unless the deployed policy and role coverage are verified.

## 4. Authorization model

The codebase has centralized role/permission definitions in `backend/app/core/rbac.py` and endpoint dependencies in `backend/app/api/deps.py`.

- RBAC establishes the role's baseline permissions.
- Endpoint and object-level checks must verify that the requested record belongs to the resolved tenant and the actor has the required permission.
- A frontend role guard is navigation UX, not an authorization boundary.
- Guardian access must be constrained to verified guardian–student relationships.
- Teacher access must be limited to assigned classes/subjects/records where the workflow requires it.
- Platform-level roles must not become a bypass for tenant-facing routes without an explicit, audited purpose.

## 5. Tenant isolation and database defense-in-depth

Relevant code:
- `backend/app/core/database.py`: transaction-local tenant context and optional restricted database role.
- `backend/app/core/tenant_guard.py`: SQLAlchemy ORM SELECT criteria when tenant context is present.
- `backend/app/api/deps.py`: request identity, tenant and permission dependencies.
- `backend/alembic/versions/`: native PostgreSQL RLS and policy migrations, including later policy hardening.
- `frontend/lib/tenant-domain.ts` and `frontend/proxy.ts`: verified host-to-tenant resolution.

Required invariants:
1. Derive tenant identity from authenticated claims / verified domain mapping, not an untrusted body field.
2. Scope every tenant-owned query and every object lookup.
3. Enforce tenant consistency in writes, joins, foreign keys and background jobs.
4. Set database tenant context transaction-locally; ensure pooled connections cannot retain another request's context.
5. Use a non-owner, non-BYPASSRLS database role for normal application traffic where RLS is intended to enforce isolation.
6. Test cross-tenant reads, writes, exports, downloads, previews, background jobs and cache behavior.
7. Unknown or unverified hostnames must fail closed.

The presence of RLS migrations does not by itself prove the production connection role, policy state or environment setting. Verify `DB_ENFORCE_RLS_ROLE`, database role attributes and deployed migration revision before making a customer-facing certification claim.

## 6. File and object storage

The storage service is abstracted and supports local or S3-compatible configuration. Private admission evidence and other confidential files must:
- be authorized against tenant and object ownership before download;
- be stored under non-guessable keys;
- reject unsafe content using type/size and binary validation;
- avoid public ACLs for private records;
- use short-lived access where signed URLs are used;
- include integrity and audit controls where required;
- have retention, backup and deletion rules.

Do not claim that all deployments use Cloudflare R2 or that all files are encrypted at rest unless the deployed storage configuration and provider controls are verified.

## 7. Cache, SEO and public content

- Published public content may use bounded public caching with tenant-aware ETags/versioning.
- Preview and authenticated data must be private/no-store and non-indexable.
- Never cache authorization headers, session-bound responses, admission evidence, private finance data or portal responses in a shared edge cache.
- Canonical metadata, sitemap and robots policy must be derived from the verified tenant's canonical host.
- Do not expose private routes or preview pages through a sitemap.
- Avoid leaking internal IDs or draft content through metadata, error messages and structured data.

## 8. AI and third-party provider governance

AI output can be wrong, incomplete or biased. It must not be the sole basis for final marks, admissions, disciplinary action, staff employment decisions or other consequential decisions. Apply:
- least-privilege data access;
- PII minimization and provider data-policy review;
- source-grounded retrieval where appropriate;
- structured output validation and content moderation;
- provenance, prompt/model version and reviewer logging where available;
- quota, timeout, retry and cost controls;
- human approval before official publication or state mutation.

External AI, email, SMS, WhatsApp and payment services are separate trust domains. Store credentials in environment/secret management, verify webhook signatures, enforce idempotency and reconcile provider events.

## 9. Threat model

| Threat | Example | Primary mitigation |
|---|---|---|
| BOLA / IDOR | User changes student or payment ID | Tenant + object + permission checks |
| Cross-tenant leakage | Incorrect tenant resolver/cache key | Verified host mapping, RLS, scoped cache keys |
| Credential compromise | Stolen staff token | Expiry, revocation, secure session, rate limits |
| Malicious upload | Executable disguised as image | Magic-byte validation, size limits, private storage |
| Forged payment callback | Attacker posts fake success | Signature validation, idempotency, reconciliation |
| AI prompt injection | Uploaded document asks model to expose records | Treat retrieved content as untrusted, tool scope, data minimization |
| Supply-chain risk | Compromised package or action | Lockfiles, pinned workflows, secret scanning, dependency review |
| Operational loss | Database outage or bad migration | Backups, restore drills, staged migrations, rollback |

## 10. Security release gate

Block release for:
- any cross-tenant read/write or private file exposure;
- broken auth, session revocation or role enforcement;
- financial ledger corruption or forged payment acceptance;
- unauthorized academic result or admission state changes;
- destructive or unreviewed database migrations;
- preview/private response caching or tenant cache collision;
- exposed credentials or sensitive user data.

## 11. Incident response

Contain affected credentials/sessions, isolate affected tenant or integration, preserve audit evidence, assess scope, notify authorized institutional contacts according to contract and applicable law, restore from verified backups if required, rotate secrets, patch and retest. Never delete logs or rewrite history to conceal an incident.

This document is an engineering control description, not a third-party certification or legal opinion.
