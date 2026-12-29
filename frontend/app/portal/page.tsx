// frontend/app/portal/page.tsx
"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  School,
  GraduationCap,
  BookOpen,
  Users,
  MapPin,
  Phone,
  Mail,
  Calendar,
  ShieldCheck,
  ArrowRight,
  KeyRound,
  Loader2,
  Globe,
} from "lucide-react";
import { useLanguage } from "@/components/providers";
import ThemeToggle from "@/components/ThemeToggle";
import { wakeBackendIfIdle } from "@/lib/api-client";
import {
  buildDomainCacheKey,
  isPlatformControlHost,
  normalizeRequestHostname,
  resolvePublicDomain,
  type ResolvedDomainMetadata,
} from "@/lib/tenant-domain";

function SchoolPortalContent() {
  const searchParams = useSearchParams();
  const { language, toggleLanguage } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [notFoundState, setNotFoundState] = useState(false);
  const [branding, setBranding] = useState<ResolvedDomainMetadata | null>(null);

  useEffect(() => {
    let active = true;

    async function loadBranding() {
      const explicitHost = searchParams.get("host");
      const currentHost = normalizeRequestHostname(
        explicitHost || (typeof window !== "undefined" ? window.location.host : "")
      );
      if (!currentHost || (!explicitHost && isPlatformControlHost(currentHost))) {
        if (active) {
          setNotFoundState(true);
          setLoading(false);
        }
        return;
      }

      const key = buildDomainCacheKey(currentHost, "portal");
      try {
        const cachedRaw = sessionStorage.getItem(key);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw) as ResolvedDomainMetadata;
          if (active && parsed?.found) setBranding(parsed);
        }
      } catch {
        // Ignore session storage errors cleanly
      }

      let result = await resolvePublicDomain(currentHost, 6000);
      if (!result.ok && result.status >= 500) {
        await wakeBackendIfIdle({ maxWaitMs: 35000, probeTimeoutMs: 10000 });
        result = await resolvePublicDomain(currentHost, 6000);
      }

      if (!active) return;

      if (result.status === 404 || !result.ok || !result.data?.found || result.data.is_platform_host) {
        try {
          sessionStorage.removeItem(key);
        } catch {
          // ignore
        }
        setBranding(null);
        setNotFoundState(true);
        setLoading(false);
        return;
      }

      if (
        result.data.should_redirect &&
        result.data.canonical_url &&
        typeof window !== "undefined" &&
        normalizeRequestHostname(result.data.canonical_hostname) !== currentHost &&
        !explicitHost
      ) {
        window.location.replace(`${result.data.canonical_url}${window.location.pathname}${window.location.search}`);
        return;
      }

      setBranding(result.data);
      setNotFoundState(false);
      setLoading(false);
      try {
        sessionStorage.setItem(key, JSON.stringify(result.data));
      } catch {
        // ignore
      }
    }

    void loadBranding();
    return () => {
      active = false;
    };
  }, [searchParams]);

  if (loading && !branding) {
    return (
      <main className="min-h-screen bg-[#f8f9fa] dark:bg-[#050505] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-gray-500 text-xs">
          <Loader2 size={24} className="animate-spin text-blue-600" />
          <span>{language === "EN" ? "Loading institutional portal..." : "প্রতিষ্ঠানের পোর্টাল লোড হচ্ছে..."}</span>
        </div>
      </main>
    );
  }

  if (notFoundState || !branding) {
    return (
      <main className="min-h-screen bg-[#f8f9fa] dark:bg-[#050505] flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-white dark:bg-[#111] border border-gray-200 dark:border-white/10 rounded-3xl p-8 shadow-xl text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center text-amber-600">
            <Globe size={24} />
          </div>
          <h1 className="text-lg font-bold text-gray-900 dark:text-white">
            Institution Portal Unavailable
          </h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            This hostname does not currently map to a verified active school portal.
          </p>
          <Link
            href="https://www.educationosbd.com"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
          >
            <span>Return to EducationOS</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      </main>
    );
  }

  const schoolName = branding.school_name || "Institutional Portal";
  const schoolCodeQuery = branding.school_code
    ? `&school_code=${encodeURIComponent(branding.school_code)}`
    : "";

  return (
    <div className="min-h-screen bg-[#f8f9fa] dark:bg-[#050505] text-gray-900 dark:text-gray-100 font-sans flex flex-col">
      {/* Header */}
      <header className="border-b border-gray-200 dark:border-white/10 bg-white/80 dark:bg-[#0b0b0e]/80 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={branding.logo_url || "/icons/educationos-logo.png"}
              alt={schoolName}
              className="w-10 h-10 rounded-xl object-cover shrink-0 shadow-md ring-1 ring-black/5 dark:ring-white/10"
            />
            <div className="min-w-0">
              <h1 className="font-bold text-sm sm:text-base text-gray-900 dark:text-white truncate">
                {schoolName}
              </h1>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                {branding.tagline || branding.hostname}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={toggleLanguage}
              className="px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-semibold bg-white dark:bg-black/40 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
            >
              {language === "EN" ? "বাংলা" : "English"}
            </button>
            <Link
              href={`/login?tab=staff${schoolCodeQuery}`}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <span>{language === "EN" ? "Sign In" : "লগইন"}</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <section className="bg-white dark:bg-[#111] border border-gray-200 dark:border-white/10 rounded-3xl p-6 sm:p-10 shadow-sm space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
            <ShieldCheck size={14} />
            <span>
              {language === "EN" ? "Verified Institutional Workspace" : "যাচাইকৃত প্রাতিষ্ঠানিক পোর্টাল"}
            </span>
          </div>

          <div className="space-y-2 max-w-3xl">
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-gray-900 dark:text-white">
              {schoolName}
            </h2>
            {branding.tagline && (
              <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400">
                {branding.tagline}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 text-xs">
            {branding.academic_year && (
              <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 flex items-center gap-2.5">
                <Calendar size={16} className="text-blue-600 shrink-0" />
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-gray-500">Academic Year</span>
                  <strong className="text-gray-900 dark:text-white">{branding.academic_year}</strong>
                </div>
              </div>
            )}
            {branding.eiin_or_code && (
              <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 flex items-center gap-2.5">
                <KeyRound size={16} className="text-indigo-600 shrink-0" />
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-gray-500">EIIN / Code</span>
                  <strong className="font-mono text-gray-900 dark:text-white">{branding.eiin_or_code}</strong>
                </div>
              </div>
            )}
            {branding.contact_phone && (
              <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 flex items-center gap-2.5">
                <Phone size={16} className="text-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-gray-500">Contact Phone</span>
                  <strong className="text-gray-900 dark:text-white truncate block">{branding.contact_phone}</strong>
                </div>
              </div>
            )}
            {branding.contact_email && (
              <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 flex items-center gap-2.5">
                <Mail size={16} className="text-purple-600 shrink-0" />
                <div className="min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-gray-500">Email</span>
                  <strong className="text-gray-900 dark:text-white truncate block">{branding.contact_email}</strong>
                </div>
              </div>
            )}
          </div>

          {branding.address && (
            <div className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-400">
              <MapPin size={15} className="shrink-0 mt-0.5 text-gray-400" />
              <span>{branding.address}</span>
            </div>
          )}
        </section>

        {/* Role Portal Cards */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href={`/login?tab=staff${schoolCodeQuery}`}
            className="group bg-white dark:bg-[#111] border border-gray-200 dark:border-white/10 hover:border-blue-500/60 rounded-3xl p-6 shadow-sm transition-all space-y-3"
          >
            <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 flex items-center justify-center">
              <GraduationCap size={20} />
            </div>
            <h3 className="font-bold text-sm text-gray-900 dark:text-white">
              {language === "EN" ? "Teacher & Staff Portal" : "শিক্ষক ও স্টাফ পোর্টাল"}
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {language === "EN"
                ? "Attendance register, routine, NCTB marks entry, and administration."
                : "হাজিরা, রুটিন, নম্বর এন্ট্রি ও প্রাতিষ্ঠানিক ব্যবস্থাপনা।"}
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 group-hover:gap-2 transition-all">
              <span>{language === "EN" ? "Staff Sign In" : "স্টাফ লগইন"}</span>
              <ArrowRight size={13} />
            </span>
          </Link>

          <Link
            href={`/login?tab=student${schoolCodeQuery}`}
            className="group bg-white dark:bg-[#111] border border-gray-200 dark:border-white/10 hover:border-purple-500/60 rounded-3xl p-6 shadow-sm transition-all space-y-3"
          >
            <div className="w-10 h-10 rounded-2xl bg-purple-50 dark:bg-purple-500/10 text-purple-600 flex items-center justify-center">
              <BookOpen size={20} />
            </div>
            <h3 className="font-bold text-sm text-gray-900 dark:text-white">
              {language === "EN" ? "Student Portal" : "শিক্ষার্থী পোর্টাল"}
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {language === "EN"
                ? "Class schedule, exam report cards, notices, and learning studio."
                : "ক্লাস রুটিন, ফলাফল কার্ড, নোটিশ এবং লার্নিং স্টুডিও।"}
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-purple-600 group-hover:gap-2 transition-all">
              <span>{language === "EN" ? "Student Sign In" : "শিক্ষার্থী লগইন"}</span>
              <ArrowRight size={13} />
            </span>
          </Link>

          <Link
            href={`/login?tab=guardian${schoolCodeQuery}`}
            className="group bg-white dark:bg-[#111] border border-gray-200 dark:border-white/10 hover:border-emerald-500/60 rounded-3xl p-6 shadow-sm transition-all space-y-3"
          >
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <Users size={20} />
            </div>
            <h3 className="font-bold text-sm text-gray-900 dark:text-white">
              {language === "EN" ? "Guardian / Parent Portal" : "অভিভাবক পোর্টাল"}
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {language === "EN"
                ? "Student attendance updates, fee ledger receipts, and progress reports."
                : "সন্তানের হাজিরা, বেতন রসিদ এবং প্রগ্রেস রিপোর্ট দেখুন।"}
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 group-hover:gap-2 transition-all">
              <span>{language === "EN" ? "Parent Sign In" : "অভিভাবক লগইন"}</span>
              <ArrowRight size={13} />
            </span>
          </Link>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-[#111] border border-gray-200 dark:border-white/10 rounded-2xl px-6 py-4 text-xs">
          <span className="text-gray-600 dark:text-gray-400">
            {language === "EN"
              ? "Received a guardian or staff activation invitation link?"
              : "আমন্ত্রণ লিঙ্ক বা অ্যাক্টিভেশন টোকেন পেয়েছেন?"}
          </span>
          <Link href="/activate" className="font-semibold text-blue-600 hover:underline inline-flex items-center gap-1">
            <span>{language === "EN" ? "Activate Account" : "অ্যাকাউন্ট সক্রিয় করুন"}</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      </main>

      <footer className="border-t border-gray-200 dark:border-white/10 py-6 px-4 text-center text-xs text-gray-500">
        <span>{schoolName} &bull; Powered by </span>
        <a
          href="https://www.educationosbd.com"
          className="font-semibold text-gray-700 dark:text-gray-300 hover:underline"
        >
          EducationOS
        </a>
      </footer>
    </div>
  );
}

export default function SchoolPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f8f9fa] dark:bg-[#050505] flex items-center justify-center p-6">
          <Loader2 size={24} className="animate-spin text-blue-600" />
        </div>
      }
    >
      <SchoolPortalContent />
    </Suspense>
  );
}

