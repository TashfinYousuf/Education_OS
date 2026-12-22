# Kids Shine Admission Form Availability Incident
Date: 2026-12-22
Severity: P1 conversion blocker.

## Production observation
https://kidsshinebd.com/admissions/apply renders "Loading available admission sessions..." in browser extraction. The formal application UI exists but requires the public options endpoint to return at least one eligible session and class.

## Root cause confirmed in source
- Frontend calls GET /api/v1/public/site/admissions/options.
- Backend resolves tenant using request Origin hostname.
- It queries only AdmissionSession.status == OPEN for the resolved tenant.
- Future start dates and expired end dates are excluded.
- Classes come from admission_sections.eligible_classes or session.class_fees.
- Empty sessions means the application cannot proceed.
- online_application_enabled defaults true, but that does not create an active session.
- The client request previously had no timeout and no explicit retry/failure screen, allowing indefinite loading when the request hangs.

## Implemented on feature branch
- 12-second request timeout using AbortController.
- Visible error state with retry.
- Distinct messages for service error, paused applications and no open session.
- Fallback to existing /admissions inquiry form and school phone/WhatsApp.
- No admission session, fees, dates or classes fabricated or activated.

## Required owner/admin action
An authorized school admin must inspect EducationOS > Admissions and confirm:
1. Academic session 2026–27 exists.
2. Session status is OPEN.
3. Start/end dates are correct and current.
4. Eligible classes include only actual available classes (Play Group, Nursery/KG only if offered, Class 1–5 as confirmed).
5. Online application is enabled.
6. Tenant is Kids Shine, not another institution.

Do not insert or modify production sessions directly in SQL. Use authenticated admin workflow and school-approved dates/classes.

## Security and QA
- Verify tenant from Origin/Host; never accept client tenant_id.
- Keep session/class validation server-side.
- Ensure no public response returns student/guardian PII.
- Test timeout, retry, empty-session and backend-error states.
- Test actual POST only after admin confirms session configuration.
- Keep document upload disabled until private storage, file validation, malware scanning and retention exist.
- Never claim application received unless backend returns a successful reference.

## Release status
Frontend fallback committed to feature branch only. Not live until CI, review, merge and deployment. Successful application submission remains unverified because production has no confirmed open session.
