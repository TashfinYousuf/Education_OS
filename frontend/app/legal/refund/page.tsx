"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import PublicNavbar from "@/components/public/PublicNavbar";
import PublicFooter from "@/components/public/PublicFooter";
import { LEGAL_GOVERNANCE, LEGAL_POLICIES } from "@/lib/legal-policies";

export default function RefundPolicyPage() {
  const policy = LEGAL_POLICIES.refund;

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
            <h2 className="text-lg font-bold text-white">1. Evaluation &amp; Complimentary Pilot Access</h2>
            <p>
              Evaluation access and approved complimentary pilot arrangements carry zero subscription charge and therefore do not involve refundable fees. Any transition from a pilot or evaluation period to a paid subscription requires explicit institutional confirmation and invoicing.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">2. Monthly &amp; Annual Subscriptions</h2>
            <p>
              Paid monthly and annual institutional subscription fees are billed according to the written invoice agreed upon during onboarding or renewal. EducationOS does not offer an automatic money-back guarantee or automatic prorated annual refunds unless expressly stated in an executed written institutional agreement.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">3. Consumable Add-Ons &amp; Third-Party Charges</h2>
            <p>
              Usage-based or third-party pass-through services (such as transmitted SMS credits, consumed AI token packs, or third-party domain registrar costs) are non-refundable once provisioned or consumed.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">4. Duplicate, Failed &amp; Unauthorized Transactions</h2>
            <p>
              Verified duplicate payments, settled charges for failed transactions that did not credit the institution&apos;s subscription, or verified unauthorized charges are eligible for review and adjustment or refund once confirmed against bank or payment-gateway settlement records.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">5. Service Unavailability &amp; Cancellation</h2>
            <p>
              Cancelling a subscription stops future renewals but does not automatically trigger a refund for an already active billing period. Requests arising from prolonged verified platform unavailability are reviewed on a case-by-case basis by platform operations.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">6. Refund Request Process &amp; Payment Channel Limitations</h2>
            <p>
              Authorized institutional administrators may submit a billing dispute or refund request through our{" "}
              <Link href={LEGAL_GOVERNANCE.contactPath} className="text-indigo-400 underline hover:text-indigo-300">
                contact page
              </Link>{" "}
              with the invoice number, payment reference / TrxID, payment date, and reason. Approved refunds are returned to the original payment channel where technically supported; processing timelines depend on bank or mobile financial service settlement rules and are not guaranteed within a fixed number of business days.
            </p>
          </section>
        </article>
      </main>

      <PublicFooter />
    </div>
  );
}
