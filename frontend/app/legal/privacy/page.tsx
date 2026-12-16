"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import PublicNavbar from "@/components/public/PublicNavbar";
import PublicFooter from "@/components/public/PublicFooter";
import { LEGAL_GOVERNANCE, LEGAL_POLICIES } from "@/lib/legal-policies";

export default function PrivacyPolicyPage() {
  const policy = LEGAL_POLICIES.privacy;

  return (
    <div className="min-h-screen bg-slate-950 text-white font-sans">
      <PublicNavbar />

      <main className="pt-32 pb-24 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-10">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold">
            <AlertCircle size={14} className="shrink-0" />
            <span>Status: {policy.status}</span>
          </div>
          <p className="text-xs text-amber-200/90 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3.5 leading-relaxed">
            {LEGAL_GOVERNANCE.reviewBannerText}
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            {LEGAL_GOVERNANCE.platformName} — {policy.title}
          </h1>
          <p className="text-xs text-slate-400 font-mono">
            Version {policy.version} • Effective Date: {policy.effectiveDateLabel} • Updated: {policy.lastUpdated}
          </p>
        </div>

        <article className="space-y-7 text-sm text-slate-300 leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">1. Provider Identity &amp; Scope</h2>
            <p>
              This Privacy Policy describes how the {LEGAL_GOVERNANCE.platformName} platform ({LEGAL_GOVERNANCE.officialWebsite}) handles personal and institutional information processed through our web applications, administrative dashboards, student/guardian portals, and hosted institutional websites. Formal legal entity registration details will be finalized prior to publication sign-off.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">2. Institutional Customer vs. Platform Provider Roles</h2>
            <p>
              Educational institutions (schools, colleges, and academies) subscribe to {LEGAL_GOVERNANCE.platformName} to manage their operations. For institutional records uploaded by a subscribing institution, the institution determines the purposes of collection and access, while {LEGAL_GOVERNANCE.platformName} provides software infrastructure and technical processing.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">3. Data Controller &amp; Processor Responsibilities</h2>
            <p>
              Where applicable, the subscribing institution acts as the primary controller of student, guardian, and staff records entered into its tenant workspace, and is responsible for obtaining lawful consent and configuring role permissions. {LEGAL_GOVERNANCE.platformName} processes that data solely to deliver requested platform features, maintain security, and fulfill contractual obligations.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">4. Institutional Data Rights &amp; Customer Responsibilities</h2>
            <p>
              Subscribing institutions remain responsible for the accuracy, legality, and authorization of content uploaded to their workspace and public website—including student photographs, guardian contact details, and published notices. Exact contractual ownership terms are governed by the finalized institutional agreement.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">5. Categories of Personal Data Processed</h2>
            <ul className="list-disc pl-6 space-y-1.5 text-slate-300">
              <li><strong>Institution &amp; Administrator Data:</strong> School name, campus address, official contact numbers, administrator emails, and role assignments.</li>
              <li><strong>Student &amp; Minor Records:</strong> Student name, class/section/roll metadata, admission records, attendance entries, examination marks, and optional guardian-linked contact details.</li>
              <li><strong>Guardian &amp; Faculty Data:</strong> Guardian names, phone numbers, verified student-guardian links, teacher profiles, qualifications, and subject assignments.</li>
              <li><strong>Academic &amp; Financial Records:</strong> Class routines, exam schedules, fee invoices, payment receipts, waiver notes, and manual payment references (such as bank or mobile-money transaction IDs).</li>
              <li><strong>Authentication &amp; Technical Logs:</strong> Hashed passwords, session/refresh token records, IP/user-agent security logs, and administrative audit logs.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">6. Student &amp; Minor Data Safeguards</h2>
            <p>
              Student accounts are provisioned under institutional control using single-use activation invitations rather than permanent plaintext passwords. Public institutional websites do not expose private student rosters, admission leads, or unapproved student photography. We do not sell student personal data or use student profiles for third-party advertising.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">7. Purposes &amp; Lawful Basis of Processing</h2>
            <p>
              Information is processed strictly to provide institutional administration, attendance tracking, grading, fee invoicing, guardian communication, public school website publishing, security monitoring, and support requested by authorized institution administrators.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">8. Consent &amp; Institutional Authorization</h2>
            <p>
              Subscribing institutions are responsible for collecting guardian and staff consents required under applicable law—particularly before publishing identifiable photographs on public galleries or submitting admission inquiries.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">9. AI Processing &amp; Third-Party Model Providers</h2>
            <p>
              Optional AI-assisted features (such as teacher voice-to-diary drafting, question paper composition, curriculum RAG search, and Learning Studio) send user-submitted prompts or uploaded curriculum materials to configured third-party AI model providers (such as Google Gemini API) when enabled. Outputs are designed for human review before institutional use.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">10. Messaging Providers, Payment Processors &amp; Subprocessors</h2>
            <p>
              Platform infrastructure and optional integrations rely on third-party infrastructure providers—including cloud hosting and PostgreSQL database providers (Vercel, Render, Supabase), email delivery (Resend or configured SMTP), optional SMS gateways configured by the institution, and payment reconciliation channels. Because cloud infrastructure may operate outside Bangladesh, data may be processed internationally under the applicable provider&apos;s security controls.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">11. Data Security Controls</h2>
            <p>
              Technical controls implemented in the platform include HTTPS transport, hashed password storage, role-based access control (RBAC), server-side tenant authorization, PostgreSQL Row Level Security (RLS) policies on tenant tables, and structured audit logging. No online system can guarantee absolute security; specific certifications or independent audit attestations are not claimed unless formally published.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">12. Retention, Data Export &amp; Account Termination</h2>
            <p>
              Institutional records are retained while an institution&apos;s account remains active or suspended in non-destructive status. Authorized administrators may request data exports prior to offboarding. Exact post-termination retention windows and automated deletion schedules remain subject to legal review and written institutional agreements.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">13. Security Incident &amp; Data Breach Notification</h2>
            <p>
              If {LEGAL_GOVERNANCE.platformName} confirms a security incident affecting unauthorized access to institutional personal data, we will investigate, take containment steps, and notify affected institutional administrators without undue delay in accordance with applicable obligations.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">14. Cookies, Local Storage &amp; Analytics</h2>
            <p>
              The platform uses essential session cookies and browser storage required for authentication, language preferences, theme selection, and offline PWA attendance queuing. Public institutional websites do not activate third-party advertising trackers; optional conversion events fire only when explicitly enabled with user consent.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">15. Data Subject Requests, Policy Updates &amp; Contact</h2>
            <p>
              Students, guardians, and staff seeking access, correction, or deletion of institutional records should first contact their school or college administration. Platform-level privacy inquiries may be submitted via our{" "}
              <Link href={LEGAL_GOVERNANCE.contactPath} className="text-indigo-400 underline hover:text-indigo-300">
                official contact page
              </Link>
              . Material updates to this policy will be reflected by updating the version and effective date above.
            </p>
          </section>
        </article>
      </main>

      <PublicFooter />
    </div>
  );
}
