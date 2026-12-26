"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Sparkles,
  ShieldCheck,
  Cpu,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Smartphone,
  ChevronDown,
  ChevronUp,
  Layers,
  GraduationCap,
  Globe,
  Building2,
  Lock,
  ClipboardCheck,
  Calculator,
} from "lucide-react";
import PublicNavbar from "@/components/public/PublicNavbar";
import PublicFooter from "@/components/public/PublicFooter";
import PersonaSelector from "@/components/public/PersonaSelector";
import RoiCalculator from "@/components/public/RoiCalculator";
import PublicSupportAssistant from "@/components/public/PublicSupportAssistant";
import { useLanguage } from "@/components/providers";
import { PRICING_GOVERNANCE } from "@/lib/plans";

export default function HomePage() {
  const { t, language } = useLanguage();
  const isBn = language === "BN";
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const faqs = [
    {
      q: isBn
        ? "এডুকেশন ওএস কীভাবে বিভিন্ন প্রতিষ্ঠানের ডেটা আলাদা ও নিরাপদ রাখে?"
        : "How does EducationOS isolate data between different institutions?",
      a: isBn
        ? "এডুকেশন ওএস ডাটাবেজ স্তরে পোস্টগ্রেসকুএল রো লেভেল সিকিউরিটি (RLS) এবং ব্যাকএন্ড সার্ভার-সাইড টেন্যান্ট যাচাইকরণ প্রয়োগ করে। প্রতিটি প্রমাণীকৃত অনুরোধ নির্দিষ্ট প্রতিষ্ঠানের টেন্যান্ট স্কোপে সীমাবদ্ধ থাকে।"
        : "EducationOS applies PostgreSQL Row Level Security (RLS) alongside server-side tenant authorization and role-based access control. Authenticated requests are scoped strictly to the user's authorized institution.",
    },
    {
      q: isBn
        ? "সিস্টেমটি কি বাংলাদেশ এনসিটিবি কারিকুলাম ও গ্রেডিং নিয়ম সমর্থন করে?"
        : "Does EducationOS support Bangladesh NCTB curriculum grading rules?",
      a: isBn
        ? "হ্যাঁ। এডুকেশন ওএসে ক্লাস ১ থেকে ১২ পর্যন্ত কনফিগারযোগ্য এনসিটিবি ৭-স্তরের লেটার গ্রেড (A+, A, A-, B, C, D, F), পাস/ফেল সীমা এবং প্রিন্ট-উপযোগী এ৪ রিপোর্ট কার্ড তৈরির ব্যবস্থা রয়েছে।"
        : "Yes. EducationOS supports Class 1–12 academic structures, configurable NCTB 7-tier letter grades (A+ through F), pass/fail thresholds, and printable A4 terminal report cards.",
    },
    {
      q: isBn
        ? "ইন্টারনেট সংযোগ সাময়িকভাবে বিচ্ছিন্ন হলে কি হাজিরা রেকর্ড করা যাবে?"
        : "Can teachers record attendance during temporary internet outages?",
      a: isBn
        ? "হ্যাঁ। প্রগ্রেসিভ ওয়েব অ্যাপ (PWA) হিসেবে হাজিরা ফর্মে লোকাল ব্রাউজার কিউইং (IndexedDB) সুবিধা রয়েছে, যা সংযোগ ফিরে এলে সার্ভারে সিঙ্ক করা যায়।"
        : "Yes. As a Progressive Web App (PWA), the attendance module supports local browser queuing (IndexedDB) so roll call entries can be synchronized once connectivity is restored.",
    },
    {
      q: isBn
        ? "কোচিং ও মডেল টেস্টের জন্য নেগেটিভ মার্কিং কীভাবে কাজ করে?"
        : "How does negative marking work for coaching model tests?",
      a: isBn
        ? "একাডেমি ওএস ওয়ার্কস্পেসে লাইভ এমসিকিউ পরীক্ষার জন্য কনফিগারযোগ্য নেগেটিভ মার্কিং (যেমন -০.২৫), মেধা তালিকা ও ফলাফল বিশ্লেষণ সুবিধা রয়েছে।"
        : "Within the AcademyOS workspace, timed online MCQ assessments support configurable negative marking (for example, -0.25 per incorrect response) and automated merit ranking lists.",
    },
    {
      q: isBn
        ? "এডুকেশন ওএস কি শিক্ষার্থী বা অভিভাবকের ডেটা বিজ্ঞাপনে ব্যবহার করে?"
        : "Does EducationOS sell or use student or guardian data for advertising?",
      a: isBn
        ? "না। এডুকেশন ওএস শিক্ষার্থী, অভিভাবক বা শিক্ষকদের ব্যক্তিগত তথ্য কোনো তৃতীয় পক্ষের কাছে বিক্রি করে না এবং বিজ্ঞাপন ট্র্যাকিংয়ের জন্য ব্যবহার করে না।"
        : "No. EducationOS does not sell, license, or broker student, guardian, or staff personal data, and does not run third-party advertising trackers inside institutional portals.",
    },
    {
      q: isBn
        ? "মূল্য নির্ধারণ ও অনবোর্ডিং প্রক্রিয়া কীভাবে কাজ করে?"
        : "How do commercial pricing, pilots, and onboarding work?",
      a: isBn
        ? "আমাদের ইন্টারেক্টিভ ক্যালকুলেটরে শিক্ষার্থী সংখ্যা ও মডিউল অনুযায়ী খসড়া ব্যয় হিসাব দেখা যায়। চূড়ান্ত বাণিজ্যিক মূল্য ও পাইলট শর্তাবলি অনবোর্ডিংয়ের সময় লিখিত প্রস্তাবনার মাধ্যমে নিশ্চিত করা হয়।"
        : "Institutions can explore capacity- and module-based draft estimates in our interactive calculator. Final commercial pricing, onboarding timelines, and any approved pilot terms are confirmed in writing prior to billing.",
    },
  ];

  const onboardingSteps = [
    {
      step: "01",
      title: isBn ? "চাহিদা ও ডেমো পর্যালোচনা" : "Discovery & Walkthrough",
      desc: isBn
        ? "আপনার প্রতিষ্ঠান (স্কুল, কলেজ বা কোচিং), শিক্ষার্থী সংখ্যা ও প্রয়োজনীয় মডিউল নির্ধারণ।"
        : "Review your academic structure (School, College, or Academy), student volume, and required modules.",
    },
    {
      step: "02",
      title: isBn ? "টেন্যান্ট ও একাডেমিক সেটআপ" : "Tenant & Academic Setup",
      desc: isBn
        ? "আলাদা টেন্যান্ট ওয়ার্কস্পেস, ক্লাস-সেকশন, ফি কাঠামো এবং প্রাতিষ্ঠানিক ওয়েবসাইট কনফিগারেশন।"
        : "Provision your isolated tenant workspace, classes, sections, fee structures, and institutional website.",
    },
    {
      step: "03",
      title: isBn ? "স্টাফ ও শিক্ষার্থী অনবোর্ডিং" : "Staff & Portal Activation",
      desc: isBn
        ? "ভূমিকা-ভিত্তিক অ্যাকাউন্ট (অ্যাডমিন, শিক্ষক, শিক্ষার্থী, অভিভাবক) এবং নিরাপদ অ্যাক্টিভেশন।"
        : "Onboard administrators, teachers, students, and guardians with role-scoped access and activation invites.",
    },
    {
      step: "04",
      title: isBn ? "লাইভ পরিচালনা ও সহায়তা" : "Go-Live & Ongoing Support",
      desc: isBn
        ? "দৈনন্দিন হাজিরা, ফি রসিদ, পরীক্ষা এবং পাবলিক নোটিশ বোর্ড পরিচালনা শুরু করুন।"
        : "Launch daily attendance, fee receipting, examinations, and unified public website publishing.",
    },
  ];

  return (
    <div className="eos-public-surface min-h-screen bg-slate-950 text-white font-sans selection:bg-indigo-500/30 transition-colors">
      <PublicNavbar />

      {/* ================= 1. HERO SECTION ================= */}
      <section className="relative pt-32 pb-20 md:pt-44 md:pb-28 px-4 sm:px-6 lg:px-8 overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[320px] bg-gradient-to-tr from-indigo-600/20 via-blue-600/15 to-emerald-500/10 blur-[120px] rounded-full pointer-events-none"
        />

        <div className="max-w-5xl mx-auto text-center relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900 border border-slate-800 text-slate-300 text-xs font-semibold mb-7">
            <Sparkles size={14} className="text-indigo-400" />
            <span>{t("hero.badge")}</span>
          </div>

          <h1 className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight text-white mb-6 leading-[1.1]">
            {isBn ? (
              t("hero.title")
            ) : (
              <>
                The Operating Platform for{" "}
                <span className="bg-gradient-to-r from-indigo-400 via-blue-400 to-emerald-300 bg-clip-text text-transparent">
                  Modern Institutions
                </span>
              </>
            )}
          </h1>

          <p className="text-base sm:text-lg md:text-xl text-slate-300 mb-10 max-w-3xl mx-auto leading-relaxed">
            {t("hero.subtitle")}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-14">
            <Link
              href="/onboard"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl text-base font-bold text-white bg-gradient-to-r from-indigo-600 via-indigo-500 to-blue-600 hover:from-indigo-500 hover:to-blue-500 shadow-xl shadow-indigo-600/25 transition-colors"
            >
              <span>{t("hero.ctaTrial")}</span>
              <ArrowRight size={18} />
            </Link>
            <Link
              href="/features"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl text-base font-bold text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 transition-colors"
            >
              <span>{isBn ? "প্ল্যাটফর্মের সুবিধাসমূহ দেখুন" : "Explore Platform Capabilities"}</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-4xl mx-auto pt-6 border-t border-slate-900 text-xs font-medium text-slate-300">
            <div className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-900/50 border border-slate-800">
              <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
              <span>{t("hero.trustCurriculum")}</span>
            </div>
            <div className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-900/50 border border-slate-800">
              <ShieldCheck size={16} className="text-indigo-400 shrink-0" />
              <span>{t("hero.trustRls")}</span>
            </div>
            <div className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-900/50 border border-slate-800">
              <Smartphone size={16} className="text-blue-400 shrink-0" />
              <span>{t("hero.trustOffline")}</span>
            </div>
          </div>
        </div>
      </section>

      {/* ================= 2. INSTITUTION PERSONA SELECTOR ================= */}
      <section id="solutions" className="py-20 px-4 sm:px-6 lg:px-8 bg-slate-950/60 border-t border-slate-900">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-white mb-3">
              {t("persona.title")}
            </h2>
            <p className="text-slate-400 text-sm sm:text-base max-w-2xl mx-auto">
              {t("persona.subtitle")}
            </p>
          </div>

          <PersonaSelector />
        </div>
      </section>

      {/* ================= 3. CORE PLATFORM CAPABILITIES ================= */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 border-t border-slate-900">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-14">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-semibold mb-3">
              <Layers size={14} />
              <span>{isBn ? "সমন্বিত প্ল্যাটফর্ম কাঠামো" : "Unified Platform Capabilities"}</span>
            </div>
            <h2 className="text-3xl sm:text-5xl font-extrabold text-white mb-4">
              {isBn ? "একটি প্ল্যাটফর্মে সম্পূর্ণ প্রাতিষ্ঠানিক পরিচালনা" : "Everything Your Institution Runs On"}
            </h2>
            <p className="text-slate-400 text-base max-w-2xl mx-auto">
              {isBn
                ? "ভর্তি, হাজিরা, ফি হিসাব, পরীক্ষা, অভিভাবক পোর্টাল এবং প্রতিষ্ঠানের নিজস্ব ওয়েবসাইট—সবকিছু একক ডাটাবেজে সমন্বিত।"
                : "Admissions, attendance, fees, examinations, guardian portals, and your institution's public website—unified on a single source of truth."}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="p-7 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-3.5">
              <div className="w-11 h-11 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                <Clock size={22} />
              </div>
              <h3 className="text-lg font-bold text-white">
                {isBn ? "হাজিরা ও অভিভাবক যোগাযোগ" : "Digital Attendance & Parent Alerts"}
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                {isBn
                  ? "ওয়েব ও মোবাইল পিডব্লিউএ-তে দ্রুত হাজিরা গ্রহণ, অফলাইন কিউইং এবং কনফিগারযোগ্য এসএমএস ও ইমেইল নোটিফিকেশন।"
                  : "1-tap web and mobile PWA roll call with offline browser queuing and configurable SMS/Email guardian notification workflows."}
              </p>
            </div>

            <div className="p-7 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-3.5">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                <FileSpreadsheet size={22} />
              </div>
              <h3 className="text-lg font-bold text-white">
                {isBn ? "ফি ব্যবস্থাপনা ও আর্থিক রসিদ" : "Fee Ledgers & Payment Reconciliation"}
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                {isBn
                  ? "শ্রেণিভিত্তিক ফি ইনভয়েস, ডুয়াল-কপি রসিদ, ছাড় ব্যবস্থাপনা এবং ব্যাংক বা বিকাশ TrxID যাচাইকরণ।"
                  : "Structured student fee invoicing, printable receipts, waiver tracking, and manual bank or bKash TrxID reconciliation."}
              </p>
            </div>

            <div className="p-7 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-3.5">
              <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-400 flex items-center justify-center">
                <GraduationCap size={22} />
              </div>
              <h3 className="text-lg font-bold text-white">
                {isBn ? "এনসিটিবি মূল্যায়ন ও রিপোর্ট কার্ড" : "Examinations & NCTB Grading"}
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                {isBn
                  ? "ক্লাস ১ থেকে ১২-এর এনসিটিবি গ্রেডিং, ট্যাবুলেশন শিট, প্রিন্ট-উপযোগী এ৪ রিপোর্ট কার্ড এবং লাইভ এমসিকিউ মূল্যায়ন।"
                  : "Configurable Class 1–12 NCTB GPA calculation, printable A4 report cards, and timed online MCQ exams with negative marking."}
              </p>
            </div>

            <div className="p-7 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-3.5">
              <div className="w-11 h-11 rounded-2xl bg-purple-500/10 text-purple-400 flex items-center justify-center">
                <Cpu size={22} />
              </div>
              <h3 className="text-lg font-bold text-white">
                {isBn ? "শিক্ষক-পর্যালোচিত এআই সহায়তা" : "Human-Reviewed AI Workflows"}
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                {isBn
                  ? "ভয়েস-টু-ডায়েরি খসড়া, প্রশ্নপত্র তৈরিতে এআই সহায়তা এবং কারিকুলাম ডকুমেন্ট সার্চ—প্রতিটি ধাপে শিক্ষকের অনুমোদনসহ।"
                  : "Teacher Voice-to-Diary drafting, AI-assisted question paper composition, and curriculum RAG—always subject to human teacher review."}
              </p>
            </div>

            <div className="p-7 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-3.5">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/10 text-amber-400 flex items-center justify-center">
                <Globe size={22} />
              </div>
              <h3 className="text-lg font-bold text-white">
                {isBn ? "প্রাতিষ্ঠানিক ওয়েবসাইট ও সিএমএস" : "Institutional Website & CMS"}
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                {isBn
                  ? "প্রতিষ্ঠানের নিজস্ব ডোমেইন, দ্বিভাষিক নোটিশ বোর্ড, ভর্তি অনুসন্ধান ফর্ম, গ্যালারি এবং রিভিশন হিস্ট্রি সরাসরি ড্যাশবোর্ড থেকে নিয়ন্ত্রিত।"
                  : "Custom-domain institutional website, bilingual notice board, admission inquiry CRM, gallery, and revision-controlled publishing."}
              </p>
            </div>

            <div className="p-7 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-3.5">
              <div className="w-11 h-11 rounded-2xl bg-rose-500/10 text-rose-400 flex items-center justify-center">
                <ShieldCheck size={22} />
              </div>
              <h3 className="text-lg font-bold text-white">
                {isBn ? "নিরাপত্তা, আরএলএস ও অডিট লগ" : "Security, RBAC & Audit Logs"}
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                {isBn
                  ? "পোস্টগ্রেসকুএল রো লেভেল সিকিউরিটি (RLS), ভূমিকা-ভিত্তিক অনুমোদন এবং প্রশাসনিক ও আর্থিক কার্যক্রমের অডিট লগ।"
                  : "Multi-tenant data isolation using PostgreSQL Row Level Security (RLS), role-based authorization, and structured administrative audit logs."}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================= 4. SCHOOLOS VS ACADEMYOS VS UNIFIED WORKSPACE ================= */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-slate-900/30 border-t border-slate-900">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="text-center max-w-3xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-white mb-3">
              {isBn
                ? "স্কুল ওএস, একাডেমি ওএস এবং সমন্বিত ওয়ার্কস্পেস"
                : "SchoolOS vs. AcademyOS vs. Unified Workspace"}
            </h2>
            <p className="text-slate-400 text-sm sm:text-base">
              {isBn
                ? "একই প্রতিষ্ঠানের ভেতর আনুষ্ঠানিক বিদ্যালয় ও কোচিং ব্যাচ আলাদা নীতিমালা ও হিসাবে পরিচালনা করুন।"
                : "Keep formal K-12 academics and competitive batch operations cleanly separated—or combine them under one institutional roof."}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="p-7 rounded-3xl bg-slate-900/70 border border-slate-800 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-400">
                <Building2 size={15} />
                <span>SchoolOS</span>
              </div>
              <h3 className="text-xl font-bold text-white">Formal K-12 &amp; Colleges</h3>
              <ul className="space-y-2.5 text-sm text-slate-300">
                <li className="flex items-start gap-2"><CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" /><span>Class 1–12 academic sessions, sections &amp; shifts</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" /><span>NCTB grading, mark sheets &amp; A4 report cards</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" /><span>Guardian portal &amp; unified institutional website</span></li>
              </ul>
            </div>

            <div className="p-7 rounded-3xl bg-slate-900/70 border border-slate-800 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-400">
                <GraduationCap size={15} />
                <span>AcademyOS</span>
              </div>
              <h3 className="text-xl font-bold text-white">Coaching &amp; Model Tests</h3>
              <ul className="space-y-2.5 text-sm text-slate-300">
                <li className="flex items-start gap-2"><CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" /><span>Batch enrollment &amp; shift-based timetables</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" /><span>Live MCQ exams with configurable negative marking</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" /><span>Merit lists &amp; AI-assisted Learning Studio</span></li>
              </ul>
            </div>

            <div className="p-7 rounded-3xl bg-gradient-to-b from-indigo-950/50 to-slate-900 border border-indigo-500/40 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <Layers size={15} />
                <span>Unified Workspace</span>
              </div>
              <h3 className="text-xl font-bold text-white">School + Academy Together</h3>
              <ul className="space-y-2.5 text-sm text-slate-300">
                <li className="flex items-start gap-2"><CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" /><span>Switch workspaces without duplicate staff logins</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" /><span>Separated academic records &amp; fee ledgers</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" /><span>Centralized principal oversight &amp; audit trail</span></li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ================= 5. COMMERCIAL PRICING & ROI SECTION ================= */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 border-t border-slate-900">
        <div className="max-w-7xl mx-auto space-y-16">
          <div className="rounded-3xl bg-slate-900/70 border border-slate-800 p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold">
                <Calculator size={13} />
                <span>
                  {PRICING_GOVERNANCE.isOwnerApproved
                    ? "Approved Commercial Pricing"
                    : "Custom Quotes & Interactive Draft Estimator"}
                </span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-white">
                {t("pricing.title")}
              </h2>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                {isBn
                  ? "কোনো অপ্রয়োজনীয় প্যাকেজ ছাড়াই আপনার প্রতিষ্ঠানের শিক্ষার্থী সংখ্যা ও নির্বাচিত মডিউল অনুযায়ী পরিকল্পনা তৈরি করুন। চূড়ান্ত মূল্য ও পাইলট শর্তাবলি লিখিত প্রস্তাবনায় নিশ্চিত করা হয়।"
                  : "Plan around your active student volume and required modules rather than rigid bundles. Public list rates are currently pending final owner approval—use our interactive draft estimator or request an official institutional proposal."}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto shrink-0">
              <Link
                href="/pricing"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm transition-colors"
              >
                <span>{isBn ? "মূল্য ক্যালকুলেটর দেখুন" : "Open Pricing Estimator"}</span>
                <ArrowRight size={16} />
              </Link>
              <Link
                href="/contact?source=home-quote"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm border border-slate-700 transition-colors"
              >
                <span>{isBn ? "অফিসিয়াল কোটেশন নিন" : "Request Official Quote"}</span>
              </Link>
            </div>
          </div>

          <RoiCalculator />
        </div>
      </section>

      {/* ================= 6. SECURITY & IMPLEMENTATION PROCESS ================= */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-slate-900/30 border-t border-slate-900">
        <div className="max-w-7xl mx-auto space-y-16">
          <div className="grid lg:grid-cols-2 gap-8 items-center">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-semibold">
                <Lock size={13} />
                <span>{isBn ? "নিরাপত্তা ও গোপনীয়তা নীতি" : "Security & Data Governance"}</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-white">
                {isBn
                  ? "প্রতিষ্ঠানের ডেটা সুরক্ষায় বহু-স্তরীয় নিয়ন্ত্রণ"
                  : "Built for Institutional Privacy & Accountability"}
              </h2>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                {isBn
                  ? "প্রতিটি শিক্ষাপ্রতিষ্ঠানের ডেটা আলাদা টেন্যান্ট স্কোপ, রোল-ভিত্তিক অনুমোদন এবং অডিট লগের মাধ্যমে পরিচালিত হয়। শিক্ষার্থী ও অভিভাবকদের তথ্য কখনোই বিজ্ঞাপনে ব্যবহৃত হয় না।"
                  : "Every institution operates with tenant-scoped PostgreSQL Row Level Security policies, role-based permissions for admins, teachers, students, and guardians, and structured audit trails for sensitive operations."}
              </p>
              <Link
                href="/security"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-400 hover:text-indigo-300"
              >
                <span>{isBn ? "নিরাপত্তা আর্কিটেকচার বিস্তারিত পড়ুন" : "Read Security & Architecture Overview"}</span>
                <ArrowRight size={15} />
              </Link>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {onboardingSteps.map((item) => (
                <div
                  key={item.step}
                  className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-indigo-400">STEP {item.step}</span>
                    <ClipboardCheck size={15} className="text-slate-500" />
                  </div>
                  <h3 className="text-sm font-bold text-white">{item.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================= 7. VERIFIED FAQ SECTION ================= */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 border-t border-slate-900">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-white mb-3">
              {isBn ? "সাধারণ জিজ্ঞাসা ও প্রশ্নোত্তর" : "Frequently Asked Questions"}
            </h2>
            <p className="text-slate-400 text-sm sm:text-base">
              {isBn
                ? "প্রযুক্তি, ডেটা নিরাপত্তা ও প্রতিষ্ঠান অনবোর্ডিং সম্পর্কিত স্পষ্ট উত্তর।"
                : "Straightforward answers grounded in verified EducationOS capabilities."}
            </p>
          </div>

          <div className="space-y-3.5">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="rounded-2xl bg-slate-900/60 border border-slate-800 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full p-5 sm:p-6 text-left flex items-center justify-between gap-4 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    aria-expanded={isOpen}
                  >
                    <span className="text-sm sm:text-base font-bold text-white">{faq.q}</span>
                    <span className="p-1 rounded-lg bg-slate-800 text-slate-300 shrink-0">
                      {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-5 sm:px-6 pb-6 text-sm text-slate-300 leading-relaxed border-t border-slate-800/50 pt-4">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================= 8. FINAL CONVERSION CTA ================= */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-b from-slate-950 via-indigo-950/20 to-slate-950 border-t border-slate-900 text-center">
        <div className="max-w-3xl mx-auto space-y-6">
          <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
            {isBn ? "আপনার শিক্ষাপ্রতিষ্ঠানকে আধুনিক করতে প্রস্তুত?" : "Ready to Modernize Your Campus?"}
          </h2>
          <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
            {isBn
              ? "আপনার স্কুল, কলেজ বা একাডেমির জন্য ডেমো বুক করুন অথবা সরাসরি অনবোর্ডিং শুরু করুন।"
              : "Schedule a live walkthrough with our team or begin institutional onboarding for your school, college, or academy."}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/onboard"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl text-base font-bold text-white bg-indigo-600 hover:bg-indigo-500 shadow-xl shadow-indigo-600/25 transition-colors"
            >
              <span>{t("hero.ctaTrial")}</span>
              <ArrowRight size={18} />
            </Link>
            <Link
              href="/contact"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl text-base font-bold text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 transition-colors"
            >
              <span>{isBn ? "ক্যাম্পাস ডেমো শিডিউল করুন" : "Schedule Campus Demo"}</span>
            </Link>
          </div>
        </div>
      </section>

      <PublicFooter />
      <PublicSupportAssistant />
    </div>
  );
}
