# EducationOS — Development & Release Guide

**Version:** 1.0 · **Review date:** 2026-12-31

## 1. Repository layout

```text
backend/       FastAPI application, SQLAlchemy models, Alembic migrations, services, tests
frontend/      Next.js App Router application, components, tenant routing, public sites and dashboards
docs/          Architecture, product, security, operations, QA and customer documentation
scripts/       Repository-level checks and maintenance scripts
infra/         Infrastructure and deployment assets
.github/       CI workflows
```

Read [AGENTS.md](../../AGENTS.md) before making code changes. Its required checks and high-risk-change rules take precedence over convenience.

## 2. Prerequisites

- Python version compatible with the backend dependencies and CI.
- Node.js **22.13 or later** (declared in `frontend/package.json`).
- npm and PostgreSQL for local integration testing.
- Environment-specific credentials only when exercising external integrations.

Never copy production data into local development. Use synthetic test fixtures.

## 3. Frontend setup

```bash
cd frontend
npm ci
cp .env.example .env.local   # if the template exists; populate only local values
npm run dev
```

Available package scripts:
- `npm run type-check` — TypeScript validation.
- `npm run lint` — ESLint.
- `npm run test` — Node test runner for `tests/**/*.test.ts`.
- `npm run check` — type-check + lint + tests.
- `npm run build` — production build.

Do not assume the build succeeds because unit tests pass.

## 4. Backend setup

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r backend/requirements.txt
```

Configure a local `backend/.env` or the path expected by `backend/app/core/config.py` with a disposable PostgreSQL database, a cryptographically random `SECRET_KEY` of at least 32 characters, and required local settings. Never paste real secrets into chat or commit them.

Typical local run (from repository root after dependencies and environment are configured):

```bash
cd backend
uvicorn app.main:app --reload
```

Confirm `DATABASE_URL`, migration state and CORS origins before testing.

## 5. Database and migrations

- Alembic migrations are the schema history. Do not run destructive DDL manually in production.
- Review every generated migration; remove unintended drops, lossy type changes and unsafe NOT NULL additions.
- Test upgrade and downgrade/rollback behavior against disposable PostgreSQL.
- Check schema drift and current revision before deployment.
- Back up before production migrations and verify restore capability.
- Never use `Base.metadata.create_all()` as a production migration strategy.

## 6. Required validation gates

The repository's `AGENTS.md` requires:

```bash
bash backend/scripts/check.sh
cd backend && pytest -q
python backend/scripts/openapi_contract.py
bash scripts/check_hardcoded_tenant.sh
```

For frontend changes, run:

```bash
cd frontend
npm run check
npm run build
```

For tenant, auth, admission, finance, billing, domain, storage or cache changes, add targeted regression tests and cross-tenant tests. A passing type-check is not a security test.

## 7. Pull request standard

Every PR should include:
1. Problem statement and root cause.
2. Scope and explicit non-goals.
3. Changed files and affected callers/contracts.
4. Migration impact (or “none”).
5. Security / tenant-isolation impact.
6. Test commands and exact results.
7. Preview/staging evidence and known limitations.
8. Deployment and rollback plan for production changes.
9. Documentation updates.

Prefer small, isolated PRs. Never force-push or merge around failed required checks. Do not weaken tests to make a PR green.

## 8. Release sequence

1. Confirm branch is based on current `main`.
2. Review diff for secrets, generated files, unrelated changes and risky data operations.
3. Run local and CI checks.
4. Verify migrations and external integration readiness.
5. Deploy to preview/staging.
6. Test critical user journeys and tenant boundaries.
7. Obtain release approval for high-risk changes.
8. Merge with expected head SHA.
9. Verify the exact commit and deployment ID in production.
10. Run public and authenticated smoke tests; do not test private flows with real customer data unless authorized.
11. Monitor logs, error rates, latency, queues and provider failures.
12. Keep a tested rollback path.

## 9. Release status vocabulary

- **Code complete:** implementation and review are complete.
- **CI green:** all required automated checks passed on the exact commit.
- **Preview verified:** named user journeys pass in preview.
- **Merged:** commit is in the target branch.
- **Deployed:** exact commit is running in the target environment.
- **Live verified:** production behavior was checked after deployment.
- **Blocked:** unresolved failure or required evidence is missing.

Never collapse these into a generic “done”.

## 10. Operational considerations

- API readiness should include database connectivity and critical dependency checks.
- Free-tier hosting may have cold starts and constrained concurrency; avoid uptime promises without monitoring/SLA evidence.
- AI and communication providers need quota and delivery monitoring.
- Public website caching must be tenant-aware; private responses must not be cached.
- Review backups and restore drills, not merely backup configuration.
- Keep an incident log and record rollback decisions.
