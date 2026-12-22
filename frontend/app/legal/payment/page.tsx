"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import PublicNavbar from "@/components/public/PublicNavbar";
import PublicFooter from "@/components/public/PublicFooter";
import { LEGAL_GOVERNANCE, LEGAL_POLICIES } from "@/lib/legal-policies";

export default function PaymentPolicyPage() {
  const policy = LEGAL_POLICIES.payment;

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
            <h2 className="text-lg font-bold text-white">1. Supported Payment &amp; Verification Paths</h2>
            <p>
              Payments on EducationOS and participating school portals follow three verification-backed paths:
              (a) physical payment at the institution&apos;s office counter,
              (b) manual payment evidence submitted by the payer (such as bKash, Nagad, Rocket, or Bank Transfer transaction references) which remains in <strong>UNDER_REVIEW</strong> until reconciled by authorized staff, and
              (c) live online payment gateway checkout where explicitly enabled and server-verified for the specific institution.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">2. No Unverified Browser Confirmation</h2>
            <p>
              A browser redirect, screenshot, or self-reported transaction ID is never treated as final proof of payment.
              Payment completion and final admission receipts are issued only after either authorized office reconciliation or a cryptographically signed, replay-protected, server-side webhook verification matching the expected amount, currency (BDT), and payment reference.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">3. Provisional vs Final Admission Receipts</h2>
            <p>
              Submitting an online admission application generates a provisional receipt confirming intake only.
              A provisional receipt does not confirm admission or enrollment. Final receipts are issued separately only after payment verification or approved enrollment completion.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">4. Live Gateway Availability</h2>
            <p>
              Online gateway checkout is displayed as active only when live merchant credentials and webhook signing secrets are configured on the server. When unavailable, office counter payment and manual payment evidence submission remain operational.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">5. Disputes, Duplicate Transactions &amp; Support</h2>
            <p>
              Duplicate transaction references within the same institution are rejected automatically to prevent double-crediting. For billing disputes or verified payment questions, contact{" "}
              <a href="mailto:admin@educationosbd.com" className="text-indigo-400 underline hover:text-indigo-300">
                admin@educationosbd.com
              </a>{" "}
              or review our{" "}
              <Link href="/legal/refund" className="text-indigo-400 underline hover:text-indigo-300">
                Refund Policy
              </Link>{" "}
              and{" "}
              <Link href="/legal/cancellation" className="text-indigo-400 underline hover:text-indigo-300">
                Cancellation Policy
              </Link>.
            </p>
          </section>
        </article>
      </main>

      <PublicFooter />
    </div>
  );
}
