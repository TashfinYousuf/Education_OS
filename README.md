# EducationOS

**An intelligent operating platform for educational institutions.**

EducationOS brings institutional administration, school and academy workflows, admissions, attendance, assessment, finance records, family-facing experiences, public websites and AI-assisted learning into a tenant-aware digital workspace.

- **Product website:** https://educationosbd.com
- **Customer overview (English):** [Institutional Guide](docs/customer-facing/EDUCATIONOS_INSTITUTIONAL_GUIDE_EN.md)
- **প্রাতিষ্ঠানিক পরিচিতি (বাংলা):** [বাংলা গাইড](docs/customer-facing/EDUCATIONOS_INSTITUTIONAL_GUIDE_BN.md)
- **Documentation index:** [docs/README.md](docs/README.md)

## Documentation first

| Audience | Document |
|---|---|
| Product / engineering overview | [System Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md) |
| Product scope and capabilities | [Capability Catalog](docs/product/PRODUCT_CAPABILITY_CATALOG.md) |
| Security and privacy | [Security & Privacy Model](docs/security/SECURITY_AND_PRIVACY_MODEL.md) |
| Developers and release owners | [Development & Release](docs/engineering/DEVELOPMENT_AND_RELEASE.md) |
| Sales and customer claims | [Product Truth Register](docs/institutional-brand-documentation/11-product-truth-register/PRODUCT_TRUTH_AND_CLAIMS_REGISTER.md) |
| Coding agents | [AGENTS.md](AGENTS.md) |

The repository also contains historical audits, implementation records, runbooks and acceptance reports. Use the documentation index to distinguish canonical current references from historical evidence.

## Product domains

- **EducationOS Core:** identity, tenants, workspaces, permissions, entitlements, audit, storage, notifications and platform services.
- **School workspace:** institution, students, admissions, academic structure, staff, attendance, examinations, results, guardians, notices and finance workflows.
- **Academy workspace:** programs, batches, campuses, assessments and learning workflows.
- **Institution website & CMS:** tenant-branded public websites, published content, inquiries, admissions entry points and SEO metadata.
- **AI & Learning:** AI gateway and supported learning / academic assistance workflows.

A capability being present in source code does not automatically mean it is enabled in every tenant or live in every production environment. External AI, messaging, email, SMS, storage and payment services require environment-specific configuration and verification.

## Technology

- Frontend: Next.js App Router, React, TypeScript and Tailwind CSS.
- Backend: Python and FastAPI.
- Persistence: PostgreSQL, SQLAlchemy and Alembic migrations.
- AI: provider integration and application-level AI orchestration.
- Storage: configurable local / S3-compatible storage abstraction.

See [System Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md) for boundaries and implementation evidence.

## Local development

Read [AGENTS.md](AGENTS.md) and [Development & Release](docs/engineering/DEVELOPMENT_AND_RELEASE.md) before changing code. Never use production data or production secrets in local development.

Frontend:

```bash
cd frontend
npm ci
npm run dev
```

Backend (after configuring a disposable local PostgreSQL database and `backend/.env`):

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
cd backend
uvicorn app.main:app --reload
```

Required repository gates are defined in [AGENTS.md](AGENTS.md). Run the frontend type-check, lint, tests and production build for frontend changes; run the backend checks, tests, OpenAPI contract and tenant-hardcoding checks for backend changes.

## Security and responsible use

EducationOS handles sensitive educational and institutional records. Tenant isolation, least-privilege authorization, secure sessions, private file access, auditability and tested backup/restore are release-critical. Do not expose credentials, student/guardian PII or private operational evidence in commits, issues, screenshots or customer materials.

AI output is assistive and must be reviewed before official use. Final admissions, grading, disciplinary and other consequential decisions remain with authorized humans.

## Product and commercial claims

Do not publish unapproved pricing, quotas, SLAs, savings, trial terms or integration guarantees. Use the current [Product Truth Register](docs/institutional-brand-documentation/11-product-truth-register/PRODUCT_TRUTH_AND_CLAIMS_REGISTER.md) and an approved institution-specific proposal.

## Release vocabulary

**Implemented ≠ tested ≠ merged ≠ deployed ≠ live-verified.** Every release report must identify the commit, environment, checks and user journeys actually verified.
