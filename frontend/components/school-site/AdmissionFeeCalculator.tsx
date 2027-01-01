"use client";

import React, { useEffect, useState } from "react";
import { Calculator, CheckCircle2, Loader2, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { useLanguage } from "@/components/providers";
import {
  fetchPublicAdmissionOptions,
  fetchPublicAdmissionQuote,
} from "@/lib/public-admissions-api";
import type { PublicSiteBootstrap } from "@/lib/website-api";

type SessionOption = {
  id: string;
  session_name: string;
  academic_year: string;
  classes: string[];
};

type QuoteLineItem = {
  key: string;
  label: string;
  amount: string;
  discount_eligible: boolean;
};

type FeeQuote = {
  quote_id: string;
  academic_year: string;
  class_name: string;
  medium: string;
  channel: string;
  currency: string;
  line_items: QuoteLineItem[];
  gross_total: string;
  discount_type: string;
  discount_pct: string;
  discount_amount: string;
  discounts_stacked: boolean;
  net_total: string;
};

function formatBdt(value: string | number | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "৳0";
  return `৳${num.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export default function AdmissionFeeCalculator({ site }: { site: PublicSiteBootstrap }) {
  const { language } = useLanguage();
  const isBn = language === "BN";

  const [sessions, setSessions] = useState<SessionOption[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [selectedClass, setSelectedClass] = useState("");
  const [medium, setMedium] = useState<"Bangla" | "English">("Bangla");
  const [channel, setChannel] = useState<"ONLINE" | "OFFICE">("ONLINE");
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quote, setQuote] = useState<FeeQuote | null>(null);
  const [optionsError, setOptionsError] = useState<{ kind: "timeout" | "unavailable"; message: string } | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [optionsReloadKey, setOptionsReloadKey] = useState(0);
  const [quoteReloadKey, setQuoteReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingOptions(true);
    setOptionsError(null);
    fetchPublicAdmissionOptions(site.slug, {
      signal: controller.signal,
      timeoutMs: 8000,
      maxRetries: 2,
    })
      .then((outcome) => {
        if (controller.signal.aborted || outcome.status === "aborted") return;
        if (outcome.status === "timeout" || outcome.status === "unavailable") {
          setOptionsError({ kind: outcome.status, message: outcome.error });
          setSessions([]);
          return;
        }
        const list = outcome.data.sessions;
        setSessions(list);
        if (list.length > 0) {
          setSessionId(list[0].id);
          setSelectedClass(list[0].classes[0] || "");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingOptions(false);
      });
    return () => {
      controller.abort();
    };
  }, [site.slug, optionsReloadKey]);

  const activeSession = sessions.find((s) => s.id === sessionId);
  const classes = activeSession?.classes || [];

  useEffect(() => {
    if (!sessionId || !selectedClass) {
      setQuote(null);
      setQuoteError(null);
      return;
    }
    const controller = new AbortController();
    setLoadingQuote(true);
    setQuoteError(null);
    fetchPublicAdmissionQuote(
      {
        slug: site.slug,
        sessionId,
        className: selectedClass,
        medium,
        channel,
      },
      { signal: controller.signal, timeoutMs: 8000, maxRetries: 2 }
    )
      .then((outcome) => {
        if (controller.signal.aborted || outcome.status === "aborted") return;
        if (outcome.status === "ok") {
          setQuote(outcome.data.quote ?? null);
          setQuoteError(null);
        } else if (outcome.status === "empty") {
          setQuote(null);
          setQuoteError(null);
        } else {
          setQuote(null);
          setQuoteError(outcome.error);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingQuote(false);
      });
    return () => {
      controller.abort();
    };
  }, [sessionId, selectedClass, medium, channel, site.slug, quoteReloadKey]);

  if (loadingOptions) {
    return (
      <div className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#152036] p-8 flex items-center justify-center gap-3 text-sm text-slate-600 dark:text-slate-300">
        <Loader2 size={18} className="animate-spin text-[#477C68]" />
        <span>{isBn ? "লাইভ ভর্তি ফি ক্যালকুলেটর লোড হচ্ছে..." : "Loading live admission fee calculator..."}</span>
      </div>
    );
  }

  if (optionsError) {
    return (
      <div
        role="alert"
        className="rounded-3xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-[#152036] p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-700 dark:text-slate-200"
      >
        <div className="space-y-1 text-center sm:text-left">
          <p className="font-bold text-[#173B67] dark:text-white">
            {optionsError.kind === "timeout"
              ? (isBn ? "ফি ক্যালকুলেটর সাড়া দিতে সময় নিচ্ছে" : "Fee calculator timed out")
              : (isBn ? "লাইভ ফি ক্যালকুলেটর সাময়িকভাবে অনুপলব্ধ" : "Live fee calculator temporarily unavailable")}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isBn ? "সার্ভার প্রস্তুত হতে কয়েক সেকেন্ড লাগতে পারে। আবার চেষ্টা করুন।" : optionsError.message}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOptionsReloadKey((k) => k + 1)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#173B67] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#102c4e] shrink-0"
        >
          <RefreshCw size={14} />
          <span>{isBn ? "আবার চেষ্টা করুন" : "Retry"}</span>
        </button>
      </div>
    );
  }

  if (sessions.length === 0) {
    return null;
  }

  return (
    <section
      id="fee-calculator"
      className="rounded-3xl border border-[#D9A441]/40 bg-white dark:bg-[#152036] shadow-sm overflow-hidden"
    >
      <div className="bg-[#0f2744] text-white px-6 sm:px-8 py-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#D9A441]/30">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#D9A441]/20 border border-[#D9A441]/40 flex items-center justify-center text-[#F3CF7A] shrink-0">
            <Calculator size={20} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
              {isBn ? "লাইভ ভর্তি ও সেশন ফি ক্যালকুলেটর" : "Live Admission & Session Fee Calculator"}
            </h2>
            <p className="text-xs text-slate-200">
              {isBn
                ? "আবেদনের আগে শ্রেণি, মাধ্যম ও ছাড়সহ সম্পূর্ণ আনুমানিক ফি দেখে নিন"
                : "Preview the official class-wise fee breakdown and discount eligibility before applying"}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#477C68]/30 border border-emerald-400/30 text-emerald-200 text-xs font-bold">
          <Sparkles size={13} />
          <span>{isBn ? "অনলাইন আবেদনে সর্বোচ্চ ছাড়" : "Verified Prospectus Rates"}</span>
        </span>
      </div>

      <div className="p-6 sm:p-8 grid lg:grid-cols-12 gap-8 items-start">
        {/* Controls */}
        <div className="lg:col-span-5 space-y-5">
          {sessions.length > 1 && (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {isBn ? "ভর্তি সেশন" : "Admission Session"}
              </label>
              <div className="flex flex-wrap gap-2">
                {sessions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSessionId(s.id);
                      setSelectedClass(s.classes[0] || "");
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                      sessionId === s.id
                        ? "bg-[#173B67] text-white border-[#173B67]"
                        : "bg-slate-50 dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#477C68]"
                    }`}
                  >
                    {s.session_name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              {isBn ? "মাধ্যম নির্বাচন করুন" : "Select Medium"}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["Bangla", "English"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMedium(m)}
                  className={`py-2.5 px-4 rounded-xl text-sm font-bold border transition-colors ${
                    medium === m
                      ? "bg-[#173B67] text-white border-[#173B67] shadow-xs"
                      : "bg-slate-50 dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#477C68]"
                  }`}
                >
                  {isBn ? (m === "Bangla" ? "বাংলা মাধ্যম" : "ইংরেজি মাধ্যম") : `${m} Medium`}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              {isBn ? "শ্রেণি নির্বাচন করুন" : "Select Class"}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
              {classes.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setSelectedClass(cls)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors text-left ${
                    selectedClass === cls
                      ? "bg-[#477C68] text-white border-[#477C68]"
                      : "bg-slate-50 dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#477C68]"
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              {isBn ? "আবেদনের মাধ্যম" : "Application Channel"}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setChannel("ONLINE")}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors ${
                  channel === "ONLINE"
                    ? "bg-[#D9A441] text-[#0f2645] border-[#D9A441]"
                    : "bg-slate-50 dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#D9A441]"
                }`}
              >
                {isBn ? "অনলাইন আবেদন (৪০% ছাড়)" : "Online Apply (40% Off)"}
              </button>
              <button
                type="button"
                onClick={() => setChannel("OFFICE")}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors ${
                  channel === "OFFICE"
                    ? "bg-[#173B67] text-white border-[#173B67]"
                    : "bg-slate-50 dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#173B67]"
                }`}
              >
                {isBn ? "অফিস আবেদন (৩০% ছাড়)" : "Office Counter (30% Off)"}
              </button>
            </div>
          </div>
        </div>

        {/* Breakdown Panel */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-[#0f172a] p-5 sm:p-6 space-y-4">
          {loadingQuote ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <Loader2 size={18} className="animate-spin text-[#477C68]" />
              <span>{isBn ? "হিসাব করা হচ্ছে..." : "Calculating official fee breakdown..."}</span>
            </div>
          ) : quoteError ? (
            <div role="alert" className="py-10 text-center space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <p className="font-semibold text-amber-800 dark:text-amber-300">
                {isBn ? "ফি হিসাব সাময়িকভাবে লোড করা যায়নি।" : quoteError}
              </p>
              <button
                type="button"
                onClick={() => setQuoteReloadKey((k) => k + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#173B67] px-4 py-2 text-xs font-bold text-white"
              >
                <RefreshCw size={13} />
                <span>{isBn ? "আবার চেষ্টা করুন" : "Retry calculation"}</span>
              </button>
            </div>
          ) : !quote ? (
            <div className="py-10 text-center space-y-2 text-sm text-slate-600 dark:text-slate-300">
              <p className="font-semibold">
                {isBn
                  ? "এই শ্রেণির ফি তালিকা অফিস থেকে নিশ্চিত করা হবে।"
                  : "Fee breakdown for this class is confirmed directly by the school office."}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? "অনলাইনে আবেদন জমা দিয়ে অস্থায়ী রসিদ ও বিস্তারিত তথ্য জানতে পারেন।"
                  : "You can still submit your online application to receive an instant provisional receipt."}
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-700">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#477C68] dark:text-emerald-300">
                    {quote.academic_year} • {quote.medium} Medium
                  </p>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {quote.class_name}
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                  <CheckCircle2 size={13} />
                  <span>
                    {Number(quote.discount_pct)}% {isBn ? "ছাড় প্রযোজ্য" : "Discount Applied"}
                  </span>
                </span>
              </div>

              <div className="space-y-2 text-sm">
                {quote.line_items.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between py-1.5 border-b border-slate-200/70 dark:border-slate-800 last:border-b-0"
                  >
                    <span className="text-slate-700 dark:text-slate-300">{item.label}</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatBdt(item.amount)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-300 dark:border-slate-700 space-y-1.5 text-sm">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                  <span>{isBn ? "মোট নির্ধারিত ফি" : "Gross Total"}</span>
                  <span>{formatBdt(quote.gross_total)}</span>
                </div>
                <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                  <span>
                    {isBn
                      ? `ছাড় (${Number(quote.discount_pct)}% — একত্রে যুক্ত হয় না)`
                      : `Discount (${Number(quote.discount_pct)}% — non-stacking)`}
                  </span>
                  <span>-{formatBdt(quote.discount_amount)}</span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  <span>{isBn ? "সর্বমোট প্রদেয়" : "Estimated Net Payable"}</span>
                  <span className="text-[#173B67] dark:text-[#F3CF7A]">{formatBdt(quote.net_total)}</span>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 p-3 text-xs text-amber-900 dark:text-amber-200">
                <ShieldCheck size={15} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  {isBn
                    ? "মাসিক বেতন ও একাডেমিক প্রোগ্রাম চার্জ আলাদাভাবে প্রযোজ্য হতে পারে। অনলাইন আবেদনের ছাড় অফিস ছাড়ের পরিবর্তে প্রযোজ্য (দুইটি একসাথে যোগ হবে না)।"
                    : "Monthly tuition and optional academic programs are billed separately. Online discount replaces the standard office discount (discounts do not stack)."}
                </span>
              </div>
            </>
          )}

          <div className="pt-2">
            <a
              href="/fee-structure"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span>{isBn ? "সম্পূর্ণ ফি কাঠামো" : "Full Fee Structure"}</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
