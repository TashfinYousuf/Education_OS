// frontend/app/domain-not-found/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { Globe, ShieldAlert, ArrowRight } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "School Domain Not Found | EducationOS",
  robots: { index: false, follow: false },
};

export default async function DomainNotFoundPage({
  searchParams,
}: {
  searchParams?: Promise<{ reason?: string; ref?: string }>;
}) {
  const params = searchParams ? await searchParams : undefined;
  const isUnavailable = params?.reason === "unavailable";
  const isRevoked = params?.reason === "revoked";
  const isPageNotFound = params?.reason === "page_not_found";
  const correlationRef =
    params?.ref && /^dom-[a-z0-9-]+$/i.test(params.ref) ? params.ref : null;

  return (
    <main className="min-h-screen bg-[#f8f9fa] dark:bg-[#050505] text-gray-900 dark:text-gray-100 flex items-center justify-center p-4 font-sans">
      <div className="max-w-md w-full bg-white dark:bg-[#111] border border-gray-200 dark:border-white/10 rounded-3xl p-8 shadow-xl text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
          <Globe size={26} />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 dark:bg-white/5 text-[11px] font-semibold text-gray-600 dark:text-gray-400">
            <ShieldAlert size={12} />
            <span>
              {isUnavailable
                ? "HTTP 503 \u2022 Temporary Service Interruption"
                : isPageNotFound
                  ? "HTTP 404 \u2022 Page Not Found"
                  : isRevoked
                    ? "HTTP 404 \u2022 Domain Verification Required"
                    : "HTTP 404 \u2022 Unverified or Unknown Hostname"}
            </span>
          </div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">
            {isUnavailable
              ? "Service Temporarily Unavailable"
              : isPageNotFound
                ? "Page Not Found"
                : isRevoked
                  ? "Domain Connection Suspended"
                  : "Institution Website Not Found"}
          </h1>
          <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-400">
            {isUnavailable
              ? "We are briefly unable to load this institution's website configuration. Please try again in a moment."
              : isPageNotFound
                ? "The requested page does not exist on this institution's website. Please return to the homepage."
                : isRevoked
                  ? "This domain is no longer actively linked to a verified institution. If you are the site administrator, re-verify ownership in your dashboard."
                  : "This web address is either not registered to an active institution or its DNS domain verification is still pending."}
          </p>
          {isUnavailable && correlationRef && (
            <p className="text-[11px] font-mono text-gray-500 dark:text-gray-400 pt-1">
              Reference: {correlationRef}
            </p>
          )}
        </div>

        {!isUnavailable && !isPageNotFound && (
          <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-left text-xs text-gray-600 dark:text-gray-400 space-y-1">
            <p className="font-semibold text-gray-800 dark:text-gray-200">For School Administrators:</p>
            <p>
              Sign in on{" "}
              <span className="font-mono text-gray-900 dark:text-white">www.educationosbd.com</span>{" "}
              and complete DNS TXT verification under{" "}
              <strong>Settings &rarr; Domains &amp; Branding</strong>.
            </p>
          </div>
        )}

        <Link
          href={isUnavailable || isPageNotFound ? "/" : "https://www.educationosbd.com"}
          className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
        >
          <span>
            {isUnavailable
              ? "Retry Loading Portal"
              : isPageNotFound
                ? "Return to Homepage"
                : "Go to EducationOS Platform"}
          </span>
          <ArrowRight size={14} />
        </Link>
      </div>
    </main>
  );
}

