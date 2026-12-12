# Institutional Website Platform Specification

**Applies to:** Education OS Multi-Tenant Website Engine & School CMS  
**Frontend Entrypoints:** `frontend/app/school/[slug]/**`, `frontend/app/dashboard/website/page.tsx`  
**Backend APIs:** `/api/v1/public/site/*`, `/api/v1/website/admin/*`

---

## 1. Supported Institution Types

`SUPPORTED_INSTITUTION_TYPES` (backend `app/services/lifecycle.py`, frontend CMS `content` tab):

- `school`
- `college`
- `university`
- `coaching_institute`
- `training_institution`

Each tenant stores its type in `WebsiteConfig.brand_identity["institution_type"]`, along with independent `default_language` (`en` / `bn`), `supported_languages`, `favicon_url`, `apple_touch_icon_url`, `social_thumbnail_url`, theme tokens (`primary_navy`, `secondary_blue`, `accent_gold`, `supporting_green`, `background_ivory`, `soft_blue`), and contact/social metadata.

---

## 2. Public Institutional Route Tree

Every tenant automatically receives a 19-route public web tree (mapped cleanly under both `https://<custom-domain>/*`, `https://<slug>.educationosbd.com/*`, and `/school/<slug>/*`):

| Route | Purpose | Data Source |
|---|---|---|
| `/` | Editorial homepage + hero slider + notices + programs + gallery + CTA | `GET /api/v1/public/site/bootstrap` |
| `/about` | Institution introduction & profile | `bootstrap` |
| `/mission-vision` | Verified mission & vision statements | `bootstrap` |
| `/principal-message` | Featured principal statement | `bootstrap` (`featured_principal`) |
| `/administration` | Verified leadership & administration directory | `GET /api/v1/public/site/leadership` |
| `/academics` | Curriculum overview & routines | `GET /api/v1/public/site/academics` |
| `/programs` | Academic & special academic programs | `academics` + `bootstrap` |
| `/class-routine` | Class-wise schedule & shifts | `academics` |
| `/exam-schedule` | Public examination timetable | `GET /api/v1/public/site/exams` |
| `/marks-distribution` | Subject-wise evaluation breakdown | `GET /api/v1/public/site/marks-distribution` |
| `/admissions` | Circular + inquiry conversion form + lead capture | `bootstrap` + `POST /api/v1/public/site/admission-inquiries` |
| `/fee-structure` | Session/class fee schedule | `GET /api/v1/public/site/fees` |
| `/notices` | Searchable, filterable notice board | `GET /api/v1/public/site/notices` |
| `/events` | Events & academic calendar | `GET /api/v1/public/site/events` |
| `/gallery` | Privacy-cleared albums & campus media | `GET /api/v1/public/site/gallery` |
| `/teachers` | Opt-in public faculty directory | `GET /api/v1/public/site/teachers` |
| `/parent-portal` | Portal sign-in handoff (`portal_login_click`) | `bootstrap` |
| `/contact` | Verified office phone, WhatsApp, email, hours, map | `bootstrap` |
| `/manifest.webmanifest` | Tenant-isolated PWA Web App Manifest | `frontend/app/school/[slug]/manifest.webmanifest/route.ts` |

Plus per-tenant `/sitemap.xml` and `/robots.txt`.

---

## 3. School Administrator Workspace (`/dashboard/website`)

Authenticated `admin`, `superadmin`, and `content_manager` roles manage the entire site from unified tabs:
- **Overview & Publish:** Workflow status, cache version, shareable custom/platform URLs, revision history & rollback, signed draft preview (`POST /api/v1/website/admin/preview-token`).
- **Homepage & Hero:** Up to 3 hero slides with desktop/mobile focal points, EN/BN copy, section visibility toggles.
- **Theme, Content & SEO:** Institution type, default language, favicon/Apple icon/OG/social thumbnail URLs, Google Search Console token, search indexability toggle, local SEO city.
- **Fees, Exams & Marks / Events & Leadership / Notices Sync / Admission Leads / Gallery & Media / Teacher Directory / Website & Domains / Sync & Health:** Single-source CRUD with soft-delete/restore media trash, storage footprint breakdown, orphan audit, cache flush, and audit log viewer.
