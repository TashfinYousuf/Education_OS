# Kids Shine Domain Identity, Social Preview & Admission Growth Remediation

**Status:** Implementation in progress; not approved for production deployment.
**Base:** `3a04e1052c50a7365a8ff55fdbe1ae3d785847a6`
**Scope:** EducationOS platform identity isolation, Kids Shine domain branding, social share previews, Google Maps directions, and public admission conversion.

## 1. Verified repository findings

1. `frontend/app/layout.tsx` declares EducationOS root title, icons, Apple web app title, and `/manifest.json` globally.
2. `frontend/app/school/[slug]/layout.tsx` has tenant-specific Open Graph metadata but originally inherited root-level icon identity. The tenant metadata now overrides title metadata, icons from the tenant logo, Apple web app title, and manifest URL.
3. `frontend/components/PWAInstallPrompt.tsx` originally registered the EducationOS service worker on every hostname. It now registers only on platform-owned hosts and unregisters old workers/deletes EducationOS caches on non-platform hosts.
4. `frontend/public/sw.js` caches navigation and static resources under root-scoped EducationOS cache names. This is not an acceptable tenant-domain cache strategy; custom school domains now avoid registering this worker. Existing registrations are explicitly unregistered on next visit.
5. Tenant domain proxy routing originally skipped `/manifest.json` due static-asset bypass. It now allows this path to reach tenant-domain resolution; tenant domains rewrite the manifest request to `/school/[slug]/manifest.json`.
6. The tenant manifest route already exists at `frontend/app/school/[slug]/manifest.json/route.ts` and returns school-specific manifest identity. The proxy path is now wired to it.
7. The public admissions page currently labels its form **Admission Inquiry Form**, and it posts to `/api/v1/public/site/inquiries`. That endpoint creates an `AdmissionLead`; it explicitly does not create a formal `AdmissionApplication`.
8. The backend also has a separate formal admission workflow and `AdmissionApplication` model. It must not be exposed by blindly forwarding an untrusted `tenant_id` or reusing a generic authenticated endpoint.
9. `SchoolSiteShell.tsx` already supports `brand.map_link` and `brand.map_embed_url`; it now falls back to a Google Maps search/directions URL built from the school's configured name and address. A verified Google Place ID or exact pin is still preferable.

## 2. Changes implemented in this branch so far

- Tenant school metadata now sets school-specific title, canonical metadata base, Open Graph and Twitter identity, favicon/shortcut/Apple icons from the configured school logo, and school-specific Apple web app title.
- EducationOS PWA install prompt and service worker registration are restricted to EducationOS platform hosts. On custom school domains, the component unregisters stale service workers and removes legacy EducationOS shell/static caches.
- Tenant manifest requests are now allowed through domain proxy resolution.
- Google Maps fallback link is generated from configured school name and address when a verified explicit map link or Place ID is absent.
- No production deployment, DNS mutation, database migration, or live payment changes have been performed.

## 3. Required remaining implementation

### A. Domain and brand isolation — P0

- Verify `kidsshinebd.com`, `www.kidsshinebd.com`, `educationosbd.com`, and `www.educationosbd.com` with browser-like GET requests and raw HTML inspection.
- Verify `og:title`, `og:description`, `og:image`, `og:url`, Twitter card tags, canonical URL, `<title>`, favicon, Apple icon, manifest JSON, theme color, and JSON-LD are correct for each host.
- Confirm all social image URLs are absolute HTTPS URLs, publicly fetchable without cookies, and have appropriate image dimensions (recommended 1200x630). Do not use a private authenticated media URL or an expiring preview URL.
- Ensure Kids Shine metadata and image use the Kids Shine circular logo / approved social share artwork, not the EducationOS product logo.
- Add automated host matrix tests for apex, www, platform root, platform www, platform subdomain, and unknown host.
- Add explicit `Cache-Control: private, no-store` for preview paths and correct `Vary: Host` / cache partitioning for tenant public HTML, manifest and media.
- Ensure static public media paths cannot accidentally return a platform logo when the tenant logo is missing. Missing logo should use a neutral fallback, not EducationOS icon.
- Ensure the school PWA is optional and separately branded. Do not register the EducationOS service worker on tenant domains. If a school-specific worker is added later, it must have tenant-specific cache names, tenant-scoped start URL/scope, and a safe upgrade/unregister path.
- Verify stale service workers are actually removed on a real browser session; browser caches and social crawler caches may require independent refresh/debugger re-scrape.

### B. Social sharing and referral experience — P0

- Create school-specific OG image generation or an approved static social card, with school logo, school name, admissions session, and approved contact/CTA. Keep text legible at 1200x630.
- Add route-specific social previews for homepage, admissions, notices, and events.
- Use canonical share URLs such as `https://kidsshinebd.com/admissions`; never share internal `/school/[slug]` paths or platform subdomains in campaign links.
- Provide a copy-link / native Web Share action for the admissions URL and include campaign UTM parameters without exposing private identifiers.
- Validate actual crawler HTML using Facebook Sharing Debugger and Meta's re-scrape workflow after production deployment. Do not claim a preview is fixed solely from a browser screenshot.

### C. Google Maps directions — P1

- School admin configuration should store a verified Google Maps URL and, ideally, a Google Place ID or latitude/longitude.
- Preferred link: `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>` or a verified Place ID URL. If only address is known, use a search URL and label it as search, not exact pin.
- Add a prominent "Google Maps-এ লোকেশন দেখুন / Get Directions" CTA to header/footer/contact page.
- Embed map only when a verified embed URL exists; otherwise show address and directions link. Avoid requiring a Google Maps API key for basic outbound directions.
- Confirm exact pin with school administration before publishing. Do not guess coordinates from the postal address.

### D. Full online admission application — P0

The current form is an inquiry/lead form, not a complete application. Preserve it as a lightweight "Request a Call" option, and add a distinct formal application route, e.g. `/admissions/apply`.

Recommended parent-friendly flow (Bangla-first, English toggle):
1. Session & class selection: academic session, class (Play Group–Class 5, only when enabled), shift/section if applicable.
2. Student details: full name (Bangla and English where needed), date of birth, gender (optional if not required), nationality (default Bangladesh), previous school (optional).
3. Parent/guardian details: guardian name, relationship, mobile, WhatsApp optional, email optional. Collect NID only if the school establishes a lawful/necessary requirement.
4. Address: division, district, upazila/thana, area/road, present/permanent address. Do not require fields that are not operationally necessary.
5. Documents: birth registration and photo/document upload only after confirming storage, file validation, access control, malware scanning, retention and consent. Provide an optional-later path if policy permits.
6. Declaration and consent: guardian authority, accuracy declaration, privacy notice, contact consent; distinct consent boxes for optional marketing.
7. Review and submit: show validation summary and a clear distinction between application submitted, under review, selected, and admission confirmed.
8. Confirmation: issue a reference/application number, printable/downloadable receipt or confirmation, and safe status tracking. Never expose student records or full PII through public tracking.

Backend requirements:
- Resolve tenant exclusively from verified request hostname via `resolve_public_site_tenant`; do not trust client `tenant_id` or a slug alone where domain ownership is the authority.
- Validate the tenant is active, website published, session OPEN, and class enabled.
- Use server-side fee calculation from approved session/class fee configuration; ignore client-supplied fee totals.
- Add idempotency protection and concurrency-safe application numbering (database sequence/unique constraint or retry-safe allocation). Current count-plus-one application numbering can race under concurrent submissions.
- Apply per-IP and per-tenant rate limits, honeypot plus challenge/risk controls, input length limits, and audit-safe logging. Avoid logging raw child/guardian PII.
- Persist a consent timestamp/version and source/referrer/UTM metadata with minimized data.
- Secure file uploads: content sniffing, size limits, allowlisted MIME, random object keys, private storage, signed short-lived download URLs, malware scanning, and tenant-scoped authorization.
- Notify configured admissions recipients through the existing outbox; notification failure must not lose a committed application.
- Keep manual payment reconciliation as current mode until real gateway checkout is verified. Do not imply bKash/Nagad/SSLCommerz online payment is active.
- Ensure public status tracking returns only minimal status data and requires application reference plus robust guardian verification; never return the full `AdmissionApplicationResponse` with NID, DOB, address, parent names, or document metadata.
- Add abuse, duplicate, idempotency, tenant-isolation, invalid-session, invalid-class, file-upload, rate-limit, concurrency, notification-failure and public-PII-leak tests.

### E. Admission growth moat — P1

Build an integrated, measurable admissions funnel rather than a decorative form:
- Campaign-aware links and QR codes for Facebook posts, Reels, brochures, school gates, and referral partners.
- Mobile-first fast application with save/resume only after secure token design; do not store children's PII in browser localStorage.
- Guardian progress indicator, clear field help in Bangla, inline validation, low-bandwidth image upload, and WhatsApp/call assistance.
- Automatic lead/application acknowledgment; office notification; follow-up SLA queue; status changes; call notes; source attribution; class demand dashboard.
- Human handoff for complex questions and fee exceptions.
- Conversion analytics with consent and minimized events: landing view -> admissions view -> form start -> submit -> office contacted -> visit scheduled -> enrolled. Do not send student names, phone numbers, NID or DOB to analytics.
- Measure qualified inquiry rate, application completion, response time, campus visit rate, application-to-enrollment conversion, and acquisition cost by source.
- Differentiate through trusted parent communication, verified school information, transparent application progress, and rapid admissions response—not fake AI claims or unapproved fee/discount promises.

## 4. Release gates

- [ ] All host matrix checks pass in production.
- [ ] Kids Shine and EducationOS metadata/icons/manifest/OG image are demonstrably separate.
- [ ] Meta/Facebook/Messenger in-app browser tests pass after cache re-scrape.
- [ ] Exact Google Maps pin confirmed by school.
- [ ] Public admission flow creates the intended record type and sends notifications.
- [ ] Public endpoint cannot accept a forged tenant ID or expose another tenant's data.
- [ ] Public tracking returns no sensitive PII.
- [ ] File upload and privacy consent reviewed.
- [ ] Frontend/backend tests, lint, type-check, build, API contract, and migration checks pass.
- [ ] PR reviewed; no production deployment without explicit release approval.

## 5. Open owner input

1. Exact Google Maps pin / Place URL for Kids Shine International School, Cumilla.
2. Confirm which admission session/classes are currently open and whether the online form should be an official application (not only an inquiry).
3. Confirm which documents are required at initial submission versus later verification.
4. Confirm the admissions contact routing and notification recipients.
5. Approve exact social share artwork / official logo asset.
