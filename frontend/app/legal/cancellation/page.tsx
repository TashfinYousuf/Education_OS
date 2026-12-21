"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import PublicNavbar from "@/components/public/PublicNavbar";
import PublicFooter from "@/components/public/PublicFooter";
import { LEGAL_GOVERNANCE, LEGAL_POLICIES } from "@/lib/legal-policies";

export default function CancellationPolicyPage() {
  const policy = LEGAL_POLICIES.cancellation;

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
            <h2 className="text-lg font-bold text-white">1. Who Can Request Cancellation</h2>
            <p>
              Only an authorized Institution Administrator (or designated institutional signatory) may request cancellation of an institution&apos;s subscription. Student, guardian, or standard teacher accounts cannot cancel an institutional tenant.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">2. How Cancellation Is Requested</h2>
            <p>
              Because institutional billing currently operates under manual invoice and payment verification (Mode A), cancellation requests are submitted by an authorized administrator via our{" "}
              <Link href={LEGAL_GOVERNANCE.contactPath} className="text-indigo-400 underline hover:text-indigo-300">
                official contact page
              </Link>{" "}
              after reviewing current subscription status in <span className="font-mono text-slate-200">/dashboard/settings</span>.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">3. Timing &amp; Renewal Behavior</h2>
            <p>
              Subscriptions do not auto-debit a card without authorization. When cancellation is requested, no further renewal invoices are issued for subsequent cycles. Access generally continues through the end of the currently settled billing period unless immediate termination is explicitly requested.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">4. Account Access, Suspension &amp; Data Export</h2>
            <p>
              Ending a subscription does not immediately destroy institutional academic records or website content. Unrenewed or cancelled accounts transition to non-destructive suspension while authorized administrators coordinate data exports (CSV/JSON reports) with platform operations.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">5. Retention, Deletion &amp; Reactivation</h2>
            <p>
              Exact post-cancellation retention windows, backup purge timelines, and permanent deletion approvals are governed by the institution&apos;s written agreement and final owner policy sign-off. Suspended or archived institutional workspaces may be reactivated prior to permanent deletion by settling a new billing invoice.
            </p>
          </section>
        </article>
      </main>

      <PublicFooter />
    </div>
  );
}
