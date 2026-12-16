"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import PublicNavbar from "@/components/public/PublicNavbar";
import PublicFooter from "@/components/public/PublicFooter";
import { LEGAL_GOVERNANCE, LEGAL_POLICIES } from "@/lib/legal-policies";

export default function TermsOfServicePage() {
  const policy = LEGAL_POLICIES.terms;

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
            <h2 className="text-lg font-bold text-white">1. Contracting Parties &amp; Eligibility</h2>
            <p>
              These draft Terms of Service govern institutional access to the {LEGAL_GOVERNANCE.platformName} software platform ({LEGAL_GOVERNANCE.officialWebsite}) by an authorized representative of a subscribing school, college, or academy (&quot;Institution&quot;). By onboarding an Institution, the registering administrator represents that they have authority to bind that Institution. Formal legal entity particulars are pending final owner legal sign-off.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">2. Account Responsibilities &amp; Authorized Users</h2>
            <p>
              Each Institution is responsible for managing role assignments (Admin, Teacher, Accountant, Student, Guardian), revoking access for departed staff, maintaining credential hygiene, and ensuring that student/guardian activation links are delivered only to verified recipients.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">3. Service Scope &amp; Limitations</h2>
            <p>
              {LEGAL_GOVERNANCE.platformName} provides multi-tenant software tools for academic administration, attendance, examinations, fee record-keeping, guardian portals, and institutional website management. Features vary by enabled modules and institutional configuration. No guaranteed uptime percentage or formal Service Level Agreement (SLA) is created by these Terms unless separately executed in writing.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">4. Subscriptions, Pilots, Renewal &amp; Cancellation</h2>
            <p>
              Commercial pricing, billing cycles, pilot/complimentary terms (such as approved institutional pilot arrangements), and payment verification methods are confirmed in writing prior to paid activation. Client-side calculator figures are non-binding draft estimates until ratified and invoiced by the platform. Cancellation and refund terms are detailed in our{" "}
              <Link href="/legal/cancellation" className="text-indigo-400 underline hover:text-indigo-300">
                Cancellation Policy
              </Link>{" "}
              and{" "}
              <Link href="/legal/refund" className="text-indigo-400 underline hover:text-indigo-300">
                Refund Policy
              </Link>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">5. Acceptable Use</h2>
            <p>
              Users may not attempt cross-tenant access, credential stuffing, unauthorized security probing, unlawful content publication, spam messaging, or misuse of AI or messaging quotas. Violations may result in immediate account suspension.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">6. Intellectual Property &amp; Customer Content</h2>
            <p>
              {LEGAL_GOVERNANCE.platformName} retains all rights in its software code, architecture, and platform trademarks. The Institution remains responsible for its uploaded academic records, branding assets, and published website content, and grants the platform a limited operational license to host and process such content to deliver the service.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">7. AI-Assisted Outputs &amp; Human Review</h2>
            <p>
              AI-assisted features (including question paper drafting, voice-to-diary parsing, and study assistance) may generate inaccurate or incomplete output. Institutions and educators must independently review and verify all AI-assisted materials before academic grading, publication, or administrative decisions.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">8. Third-Party Integrations &amp; Availability</h2>
            <p>
              Optional email, SMS, DNS/domain hosting, AI model, and payment gateway integrations depend on third-party services outside our direct control. Scheduled maintenance and third-party outages may temporarily impact affected features.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">9. Suspension, Termination &amp; Data Export</h2>
            <p>
              Unpaid or non-compliant accounts may be suspended non-destructively in accordance with platform billing workflows while preserving institutional records for export or reactivation. Exact grace periods and post-termination retention windows are subject to written agreement and final legal sign-off.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">10. Disclaimers, Liability, Governing Law &amp; Contact</h2>
            <p>
              To the extent permitted by applicable law, the service is provided on an &quot;as-available&quot; basis without implied warranties. Limitation of liability, indemnification, and formal dispute resolution / governing law clauses require final legal counsel sign-off prior to publication. Questions may be submitted via our{" "}
              <Link href={LEGAL_GOVERNANCE.contactPath} className="text-indigo-400 underline hover:text-indigo-300">
                contact page
              </Link>
              .
            </p>
          </section>
        </article>
      </main>

      <PublicFooter />
    </div>
  );
}
