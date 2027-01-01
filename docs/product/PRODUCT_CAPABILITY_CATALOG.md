# EducationOS — Product & Capability Catalog

**Version:** 1.0 · **Review date:** 2026-12-31  
**Audience:** Product, engineering, implementation, sales and institutional decision-makers.

## 1. Product definition

EducationOS is a multi-tenant operating platform for educational institutions. It brings institutional administration, school operations, academy workflows, family-facing information and AI-assisted learning into a shared platform. It is broader than a student database, but it should not be represented as a fully autonomous school or a replacement for human educators and institutional governance.

## 2. Primary users

- **Institution owner / governing body:** institutional visibility, operating controls, branch/workspace oversight and subscription administration.
- **Principal / head of institution:** academic and administrative overview, staff/student records, approvals, notices and reporting.
- **School administrator:** admissions, student lifecycle, classes, schedules, records and public website content.
- **Teacher:** class roster, attendance, academic workflow, notices, assessments and supported learning tools.
- **Finance officer / accountant:** fee collection, payment records, receipts, ledger and reconciliation workflows, subject to permissions.
- **Guardian:** permitted child information, attendance, fee and academic visibility.
- **Student:** assigned learning, academic and portal functions.
- **Academy operator / educator:** programs, batches, campuses, assessments and learning workflows.

The exact actions available to a user depend on assigned role, permissions, workspace type and plan entitlement.

## 3. Capability map

| Domain | Code-backed capability | Key source |
|---|---|---|
| Identity | Staff, platform, guardian and student login flows; token lifecycle and account flows | `backend/app/api/endpoints/auth.py`, `core/security.py` |
| Institution & workspace | Tenant/institution context, workspace list, create/switch and School/Academy separation | `endpoints/tenants.py`, `workspaces.py`, `models/workspace.py` |
| Admissions | Sessions, fee configuration, public applications, application status, review and enrollment operations | `endpoints/admissions.py`, `models/admission.py` |
| Student records | Student records, identifiers, class and guardian relationships | `endpoints/students.py`, `models/student.py`, `core/identity.py` |
| Academic setup | Classes, sections, subjects, grade levels and routines | `endpoints/academic.py`, `models/academic.py` |
| Staff | Teacher and staff records and assignments | `endpoints/teachers.py`, `models/teacher.py` |
| Attendance | Scoped sheets, bulk submission, offline synchronization, correction flow, history and exports | `endpoints/attendance.py`, `frontend/lib/offline/` |
| Assessment | Exams, question papers, result/grading workflows and academy assessment | `endpoints/exams.py`, `question_papers.py`, `results.py`, `academy.py` |
| Guardian | Guardian records and verified child-link workflows | `endpoints/guardians.py`, `models/guardian.py` |
| Finance | Institutional fee ledger and collection operations | `endpoints/finance.py`, `models/finance.py` |
| Communication | Notices, communication workflows, notifications and email/webhook endpoints | `endpoints/notices.py`, `communication.py`, `notifications.py`, `email.py` |
| Website / CMS | Public site bootstrap, public content, inquiries/admission entry points and admin CMS | `endpoints/website.py`, `models/website.py` |
| AI / learning | AI gateway, learning studio and related question/learning workflows | `endpoints/ai.py`, `learning_studio.py`, `services/ai_gateway.py` |
| Governance | Audit, approvals, analytics and dashboard | `endpoints/audit.py`, `approvals.py`, `analytics.py`, `dashboard.py` |
| SaaS billing | Plan catalogue, quote/status, checkout and payment verification/webhook lifecycle | `endpoints/billing.py`, `services/pricing_engine.py`, `models/billing.py` |

## 4. User-facing workflows

### School onboarding
Institution profile and workspace setup → role assignment → academic structure → staff/student data setup → admission and finance configuration → website content and domain setup → staff orientation → controlled rollout.

### Admissions
Publish the current admission information and form → receive an application → provide a reference/receipt where implemented → authorized staff review → verify required documents and payment state → approve/reject → complete enrollment. A submitted application is not the same as confirmed admission.

### Daily attendance
Teacher opens assigned class → marks attendance → submits online or queues supported offline changes → syncs after connectivity returns → authorized staff review reports and exceptions.

### Finance
Configure approved fee items → record payment using supported collection workflow → issue a receipt → reconcile transaction/reference and ledger → use an audited reversal/correction rather than silently overwriting history.

### Website publishing
Authorized staff update institution profile, notices, gallery, public fee/academic content and admissions information → preview → publish → verify public host, canonical URL and sitemap. Custom-domain activation depends on verified DNS/domain configuration.

## 5. Implementation status: what can and cannot be promised

This table classifies source-backed capability families. It is not a live production acceptance certificate.

| Capability | Documentation status | Customer-safe wording |
|---|---|---|
| School operations and institutional records | Implemented in code; individual modules require role-based UAT | “A connected workspace for core school administration and academic operations.” |
| Admission application and review lifecycle | Implemented in code; live payment and school-specific policy require configuration | “Digitize application intake and staff review.” |
| Attendance and offline queue/sync | Implemented in code; device/browser and sync behavior require field validation | “Supported attendance workflows can queue changes during connectivity loss and synchronize after reconnection.” |
| Public website and CMS | Implemented in code; each tenant needs content/domain setup | “A tenant-branded public website with managed content workflows.” |
| Guardian/student experiences | Implemented in code; user provisioning, relationship verification and permissions require UAT | “Role-controlled access to permitted student and guardian information.” |
| AI and RAG workflows | Implemented in code; model credentials, quotas, source quality and evaluation determine availability | “AI-assisted learning and content workflows with configurable provider dependencies.” |
| Institutional fee ledger | Implemented in code; reconciliation and school operating procedure require validation | “Digital fee records and collection workflows.” |
| SaaS subscription payment gateways | Integration paths exist; live merchant account, provider credentials, webhook verification and reconciliation are environment-dependent | “Supported gateway options can be enabled after merchant onboarding and technical verification.” |
| Native biometric hardware / fully automated attendance | Not established as standard live capability | Do not promise plug-and-play hardware integration. |
| Universal OMR scanning | Not established as standard live capability | Do not present as generally available. |
| Guaranteed AI accuracy / autonomous decisions | Not a product guarantee | Human review is required for official academic and consequential decisions. |

## 6. Product boundaries and dependencies

- EducationOS is a hosted software service; it does not include school-owned phones, biometric devices, network connectivity or payment merchant accounts.
- SMS, WhatsApp, email, AI model and payment-provider availability depends on provider credentials, approval, quota, template and operational configuration.
- A custom domain requires customer DNS access and domain verification.
- Historical data import depends on source data quality, schema mapping and a signed migration scope.
- Package, quota and price statements must be generated from the currently approved commercial catalogue. The frontend includes plan/pricing definitions and a dynamic pricing governance flag that currently marks owner approval as pending; therefore this document intentionally does not publish a price list.

## 7. Success measures for a pilot

Agree the baseline and measurement method with each institution before rollout:
- time to complete daily attendance;
- application intake and review turnaround;
- fee ledger reconciliation exceptions;
- time to publish a notice or update public content;
- guardian inquiry volume and response time;
- staff adoption and workflow completion;
- data correction rate and support incidents.

Do not publish savings or percentage improvements without measured pilot evidence and written customer approval.

## 8. Related documentation

- [Architecture](../architecture/SYSTEM_ARCHITECTURE.md)
- [Security & Privacy](../security/SECURITY_AND_PRIVACY_MODEL.md)
- [Development & Release](../engineering/DEVELOPMENT_AND_RELEASE.md)
- [Product Truth Register](../institutional-brand-documentation/11-product-truth-register/PRODUCT_TRUTH_AND_CLAIMS_REGISTER.md)
