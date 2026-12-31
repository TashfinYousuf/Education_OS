# EducationOS Documentation

**Documentation baseline:** 2026-12-31  
**Repository:** [TashfinYousuf/Education_OS](https://github.com/TashfinYousuf/Education_OS)  
**Public product site:** https://educationosbd.com  
**Primary timezone:** Asia/Dhaka

This directory contains the product, architecture, engineering, security, operations and customer documentation for EducationOS. The repository has accumulated historical audit reports, release notes and implementation records; those are retained as evidence and history, not all as current specifications.

## Start here

| Audience | Read first | Purpose |
|---|---|---|
| Engineers / AI coding agents | [AGENTS.md](../AGENTS.md) | Mandatory engineering constraints and test gates |
| Product and engineering leadership | [System Architecture](architecture/SYSTEM_ARCHITECTURE.md) | Current code-aligned system map |
| Product / implementation teams | [Capability Catalog](product/PRODUCT_CAPABILITY_CATALOG.md) | Feature boundaries and evidence-aware status |
| Security / platform operations | [Security & Privacy Model](security/SECURITY_AND_PRIVACY_MODEL.md) | Identity, tenant isolation, data and threat controls |
| Developers / release owners | [Development & Release](engineering/DEVELOPMENT_AND_RELEASE.md) | Local setup, tests, deployment and rollback expectations |
| Sales / school leadership | [English Institutional Guide](customer-facing/EDUCATIONOS_INSTITUTIONAL_GUIDE_EN.md) · [বাংলা প্রাতিষ্ঠানিক গাইড](customer-facing/EDUCATIONOS_INSTITUTIONAL_GUIDE_BN.md) | Print-ready customer explanation |
| Marketing / legal reviewers | [Product Truth Register](institutional-brand-documentation/11-product-truth-register/PRODUCT_TRUTH_AND_CLAIMS_REGISTER.md) | Permitted claims and claim restrictions |

## Documentation structure

- `architecture/` — architecture, boundaries and runtime topology.
- `product/` — product capabilities, actors, workflows and scope.
- `security/` — identity, authorization, tenancy and privacy.
- `engineering/` — development, testing and release standards.
- `customer-facing/` — approved institutional product guides and prospectus source copy.
- `institutional-brand-documentation/` — positioning, product guide, sales narrative and claim governance.
- `qa/`, `production-release/`, `final-release-stabilization/`, `forensic-audit/` — dated audit and acceptance evidence. Treat each report as historical unless its scope, date and commit match the current release.

## Source-of-truth hierarchy

1. **Executable code and current migrations** determine what is implemented.
2. **Current automated tests and CI evidence** determine what is tested.
3. **Current production smoke tests and deployment records** determine what is live.
4. **This canonical documentation set** explains the above and must cite source paths.
5. Historical audit reports explain prior findings; they do not override current code.

A feature must never be described as production-live solely because a route, model, UI screen, migration or roadmap document exists. Distinguish:
- **Implemented:** source code exists.
- **Tested:** named automated or manual tests pass.
- **Deployed:** a specific commit is running in an environment.
- **Live-verified:** the deployed user journey was checked against acceptance criteria.
- **Integration-dependent:** external credentials, provider approval, merchant account, tenant configuration or operational setup is still required.
- **Planned:** not available for customer use.

## Claim and change control

- Never invent customer testimonials, performance numbers, uptime guarantees, savings, security certifications or integrations.
- Do not publish package prices until commercial approval and backend/frontend pricing parity are confirmed.
- Customer materials must be reviewed against the Product Truth Register before distribution.
- Update the relevant canonical document in the same PR as any material product/API/security change.
- Include a documentation review date and source paths; do not silently rewrite historical audit evidence.
- Remove secrets, real student/guardian data, internal hostnames and privileged operational details from public documents.

## Baseline note

This is a code-aligned documentation rebaseline, not a declaration that every module or external integration is production-ready. Current limitations and verification requirements are explicitly recorded in the linked documents.
