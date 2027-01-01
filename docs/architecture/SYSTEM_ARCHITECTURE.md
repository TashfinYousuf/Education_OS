# EducationOS — System Architecture

**Version:** 1.0  
**Reviewed against:** `main` at baseline 2026-12-31  
**Status:** Code-aligned architecture description; production configuration must be verified independently.

## 1. Product and system boundaries

EducationOS is a multi-tenant education operations platform with shared platform services and institution-specific workspaces.

- **EducationOS Core:** authentication, tenant and workspace context, role/permission checks, subscription and entitlement controls, audit, notifications, storage and public-domain resolution.
- **School workspace:** institutional profile, student lifecycle, admissions, academic structure, staff, attendance, examinations, results, guardians, notices, finance and public website.
- **Academy workspace:** programs/batches, campuses, learning and assessment workflows, question papers and competitive-exam operations.
- **Institution website/CMS:** tenant-branded public website, content management, public inquiries, admissions entry points, notices, gallery and SEO metadata.
- **Learning and AI services:** AI gateway, learning studio and curriculum/document retrieval workflows.

School and Academy are workspace types, not merely UI themes. The code has explicit workspace records and workspace switching. Shared infrastructure does not imply identical business rules or permission scopes.

## 2. Technology baseline

| Layer | Codebase evidence | Notes |
|---|---|---|
| Web application | Next.js App Router, React, TypeScript | `frontend/package.json`; Next.js 16.x and React 19.x declared |
| UI | Tailwind CSS, Radix UI, shadcn-compatible components, Lucide | Design system and component layer live in `frontend/` |
| API | FastAPI, Python, Pydantic | `backend/app/main.py` |
| Persistence | SQLAlchemy 2.x, PostgreSQL, Alembic | Schema migrations in `backend/alembic/versions/` |
| Authentication | JWT access/refresh token flows, bcrypt password hashing | See `backend/app/api/endpoints/auth.py` and `backend/app/core/security.py` |
| Tenant controls | Tenant-scoped dependencies, ORM query guard, PostgreSQL transaction context / RLS migrations | Exact production DB role and RLS settings must be checked per environment |
| Object storage | Storage service abstraction; local and S3-compatible configuration | Cloudflare R2 is an S3-compatible deployment option, not an unconditional code-level guarantee |
| AI | Google GenAI dependency and provider/gateway abstractions | Availability depends on configured provider credentials, quotas and task-specific implementation |
| Client resilience | PWA manifest/service-worker and offline queue/sync modules | Offline behavior is feature-specific; do not claim the entire application works offline |

Declared dependency versions are ranges in package manifests; they are not a statement of the exact deployed lockfile/runtime versions.

## 3. Runtime topology

Logical request path:

```text
Browser / PWA
    |
    | HTTPS, host + path
    v
Next.js frontend / proxy
    |-- Platform routes: educationosbd.com
    |-- Verified tenant custom domains
    |-- Tenant public site rewrite
    |-- Authenticated dashboard / portal
    |
    | API requests
    v
FastAPI API service
    |-- Authentication & identity
    |-- Tenant / workspace / RBAC / entitlement guards
    |-- School & Academy domains
    |-- CMS / public website
    |-- Finance / billing / notifications
    |-- AI / learning workflows
    |
    +---- PostgreSQL (tenant-scoped records, migrations, RLS)
    +---- Object storage adapter (local or S3-compatible)
    +---- External providers (AI, email, SMS, payment, messaging)
```

The diagram is logical, not a claim that every external provider is configured or healthy in every environment. Production hostnames, service IDs, secrets, network policy and database role configuration belong in the private deployment inventory, not public documentation.

## 4. Backend API composition

The canonical router composition is `backend/app/main.py`. Mounted prefixes include:

| Prefix | Responsibility |
|---|---|
| `/api/v1/auth` | Staff, platform, guardian and student identity flows |
| `/api/v1/tenants`, `/api/v1/workspaces`, `/api/v1/domains` | Institution, workspace and domain context |
| `/api/v1/users`, `/api/v1/platform` | User administration and platform-owner controls |
| `/api/v1/academic`, `/students`, `/guardians`, `/teachers` | Academic and people records |
| `/api/v1/admissions` | Admission sessions, public applications and review lifecycle |
| `/api/v1/attendance` | Attendance, batch submission and offline synchronization |
| `/api/v1/exams`, `/question-papers`, `/results` | Assessment, question papers and grading/results |
| `/api/v1/ai`, `/learning-os` | AI gateway and learning-studio workflows |
| `/api/v1/finance`, `/billing` | Institution finance and SaaS subscription billing |
| `/api/v1/website/admin`, `/public/site` | Tenant website CMS and public website data |
| `/api/v1/campus`, `/academy` | Campus and Academy operations |
| `/api/v1/notices`, `/communication`, `/notifications`, `/email`, `/webhooks` | Notices, communication and delivery |
| `/api/v1/audit`, `/approvals`, `/analytics`, `/dashboard` | Governance, approvals and reporting |
| `/api/v1/library`, `/government`, `/institution`, `/teacher-os` | Supporting institutional capabilities |

The router prefix list is not a complete endpoint contract. Use generated OpenAPI and route source for exact request/response schemas.

## 5. Tenant domain and public website flow

1. The frontend normalizes the incoming hostname and resolves verified domain metadata.
2. Domain resolution uses a hostname-keyed in-process cache and can use edge configuration / backend resolution paths.
3. The proxy determines whether the request belongs to the platform, a tenant custom domain, a platform tenant subdomain, a portal/admin hostname or an unknown host.
4. Tenant public pages are rewritten to the internal `/school/[slug]` route family while preserving the public host.
5. Metadata generation reads the public site bootstrap and computes tenant-specific canonical URLs, social metadata and robots policy.
6. The public sitemap is generated from the tenant's published public site data and the allow-listed `INDEXABLE_SCHOOL_SITEMAP_PATHS`.

Security invariants:
- Only verified domain mappings may resolve to a tenant.
- Never derive tenant identity from an untrusted URL parameter when host resolution is available.
- Preview tokens must be tenant-bound and preview content must be non-indexable and non-cacheable.
- Public cache keys must include tenant identity and resource/version; authenticated or private responses must not be shared-cacheable.
- Unknown or unverified hosts must fail closed rather than fall back to another tenant.
- Canonical redirects must be validated against trusted domain metadata.

Relevant source: `frontend/proxy.ts`, `frontend/lib/tenant-domain.ts`, `frontend/lib/school-metadata.ts`, `frontend/app/school/[slug]/layout.tsx`, `frontend/app/school/[slug]/sitemap.xml/route.ts`, `backend/app/api/endpoints/domains.py`, `backend/app/api/endpoints/website.py`.

## 6. Data model and persistence

Core SQLAlchemy models are grouped under `backend/app/models/`: tenant/user, workspace/membership, academic, student/guardian, teacher, attendance, exam/result, admissions, finance/billing, website/content, storage, audit, notification and learning/AI governance.

Alembic migration files under `backend/alembic/versions/` are the versioned schema history. Do not infer that the live database is at migration head from the presence of a migration file. Verify the target environment's current revision before a migration.

Tenant context is applied through request dependencies and session metadata. `backend/app/core/tenant_guard.py` adds ORM tenant criteria to SELECT operations when a tenant context is present. `backend/app/core/database.py` sets transaction-local PostgreSQL tenant context and can set a restricted role when `DB_ENFORCE_RLS_ROLE` is enabled. The migration history includes RLS enforcement and policy hardening. These layers are defense-in-depth, not a substitute for endpoint-level authorization and integration tests.

## 7. Critical workflows

### Admission
Public application submission → tenant-scoped application record → staff review → approval/rejection → enrollment and related student/guardian workflow. Evidence uploads are private and tenant-scoped. Payment/fee confirmation is a separate state and must not be conflated with final admission approval.

### Attendance
Authorized teacher/admin retrieves a scoped sheet → marks attendance → bulk submission or offline queue → sync with tenant-scoped idempotency/duplicate controls → reports and guardian-facing views where authorized.

### Finance
Institution fee collection and ledger operations are separate from EducationOS SaaS subscription billing. Reversals and auditability matter; do not overwrite financial history to correct an error. Gateway availability is configuration-dependent.

### AI and learning
Requests must be authorized, quota/entitlement checked where applicable, constrained to the relevant institution/workspace and validated before consequential use. AI output is assistance, not an authoritative academic decision. Human review remains required for official marks, student decisions and publication.

### Website CMS
Authorized institutional users manage tenant public content. Published data is exposed through public, tenant-resolved read-only endpoints. Draft previews must remain protected and non-indexable.

## 8. Trust boundaries and failure modes

| Boundary | Failure mode | Required control |
|---|---|---|
| Host → tenant | Host spoofing / stale mapping | Verified domain registry, normalized host, fail-closed routing |
| User → tenant | BOLA / IDOR | Server-derived tenant context, object-level checks, RLS |
| Browser → API | Token theft / CSRF / replay | Secure cookie/token lifecycle, expiry, revocation, origin controls |
| AI → academic record | Hallucinated or unreviewed output | Schema validation, provenance, human approval |
| Public cache → tenant | Cross-tenant cache poisoning | Tenant-aware keys, no-store for private/preview data |
| Payment provider → ledger | Forged/replayed callback | Signature verification, idempotency, reconciliation |
| Object storage → private files | Guessable or leaked URLs | Tenant-scoped authorization, private object policy, short-lived access |
| Deploy → database | Schema drift / destructive migration | Reviewed Alembic migration, backup, preflight, rollback |

## 9. Architecture decision discipline

Any change to tenancy, auth, finance, billing, admission lifecycle, grading, domain resolution, cache boundaries or object storage is a high-risk change. Record the rationale, affected contracts, migration/rollback plan and test evidence. Avoid broad refactors in a bug-fix PR.

## 10. Source map

- Backend composition: `backend/app/main.py`
- Runtime settings: `backend/app/core/config.py`
- DB / tenant context: `backend/app/core/database.py`, `tenant_guard.py`
- RBAC: `backend/app/core/rbac.py`, `backend/app/api/deps.py`
- Admission: `backend/app/api/endpoints/admissions.py`
- Attendance: `backend/app/api/endpoints/attendance.py`
- Website/CMS: `backend/app/api/endpoints/website.py`
- Workspaces: `backend/app/api/endpoints/workspaces.py`
- Subscription billing: `backend/app/api/endpoints/billing.py`
- Frontend tenant resolution: `frontend/proxy.ts`, `frontend/lib/tenant-domain.ts`
- Public SEO: `frontend/lib/school-metadata.ts`, `frontend/app/school/[slug]/sitemap.xml/route.ts`
