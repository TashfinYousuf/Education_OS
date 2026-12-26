"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowUp, X, ChevronLeft, ChevronRight, CheckCircle2 } from "lucide-react";
import { useLanguage } from "@/components/providers";

interface TourStep {
  titleEn: string;
  titleBn: string;
  descEn: string;
  descBn: string;
  menuLabelEn: string;
  menuLabelBn: string;
  anchor: "sidebar-top" | "sidebar-mid" | "sidebar-bottom" | "header-right";
}

const ROLE_TOURS: Record<string, TourStep[]> = {
  admin: [
    {
      titleEn: "Welcome! Let's orient you in 30 seconds",
      titleBn: "স্বাগতম! ৩০ সেকেন্ডে আপনার ড্যাশবোর্ড চিনে নিন",
      descEn: "This left sidebar is your main menu — Students, Daily Attendance, Results, and Fee Ledger are right here.",
      descBn: "বাম পাশের এই মেনু থেকেই শিক্ষার্থী তালিকা, দৈনিক হাজিরা, ফলাফল ও ফি লেজার পরিচালনা করবেন।",
      menuLabelEn: "Left Menu -> Daily Operations",
      menuLabelBn: "বাম মেনু -> দৈনন্দিন কার্যক্রম",
      anchor: "sidebar-top",
    },
    {
      titleEn: "Website CMS, Admissions & Smart Library",
      titleBn: "ওয়েবসাইট, অনলাইন ভর্তি ও স্মার্ট লাইব্রেরি",
      descEn: "Scroll down this sidebar for Website & CMS (publish notices/media), Admissions (verify fees & receipts), and Smart Library (books & PDF tokens).",
      descBn: "একটু নিচেই পাবেন প্রতিষ্ঠানের ওয়েবসাইট, অনলাইন ভর্তি যাচাই এবং বই ও পিডিএফ লাইব্রেরি।",
      menuLabelEn: "Left Menu -> Institution & Staff",
      menuLabelBn: "বাম মেনু -> প্রতিষ্ঠান ও শিক্ষক",
      anchor: "sidebar-mid",
    },
    {
      titleEn: "Subscription, Domains & Settings",
      titleBn: "সাবস্ক্রিপশন, ডোমেইন ও সেটিংস",
      descEn: "Check your subscription countdown, billing invoices, and custom domain DNS verification inside Settings.",
      descBn: "আপনার সাবস্ক্রিপশনের মেয়াদ, বিলিং ও কাস্টম ডোমেইন ভেরিফিকেশন নিচের সেটিংস মেনুতে পাবেন।",
      menuLabelEn: "Bottom Left -> Settings",
      menuLabelBn: "নিচে বামে -> সেটিংস",
      anchor: "sidebar-bottom",
    },
    {
      titleEn: "Theme, Bangla/English & Profile",
      titleBn: "থিম, বাংলা/ইংরেজি ও প্রোফাইল",
      descEn: "Switch Light/Dark mode, toggle বাংলা/EN, or open your Profile & MFA security settings from the top-right bar.",
      descBn: "উপরের ডান পাশ থেকে লাইট/ডার্ক থিম, বাংলা/ইংরেজি ভাষা এবং প্রোফাইল ও নিরাপত্তা সেটিংস পরিবর্তন করুন।",
      menuLabelEn: "Top Right Header Controls",
      menuLabelBn: "উপরে ডান পাশের কন্ট্রোল",
      anchor: "header-right",
    },
  ],
  teacher: [
    {
      titleEn: "Daily Attendance & Classroom Tools",
      titleBn: "ডিজিটাল হাজিরা ও শ্রেণিকক্ষ",
      descEn: "Use the left menu to take Daily Attendance (works offline too), enter exam marks, and manage Smart Library books & PDFs.",
      descBn: "বাম মেনু থেকে দৈনিক হাজিরা (অফলাইনেও কাজ করে), পরীক্ষার নম্বর এবং লাইব্রেরি পরিচালনা করুন।",
      menuLabelEn: "Left Menu -> Classroom Operations",
      menuLabelBn: "বাম মেনু -> শ্রেণিকক্ষ ও পাঠদান",
      anchor: "sidebar-top",
    },
    {
      titleEn: "Voice Diary AI & Preferences",
      titleBn: "ভয়েস ডায়েরি ও সেটিংস",
      descEn: "Tap Voice Diary AI in the top-right bar to dictate lesson notes, or switch theme and language anytime.",
      descBn: "উপরের ডান পাশে ভয়েস ডায়েরি AI দিয়ে দ্রুত লেসন নোট লিখুন এবং থিম/ভাষা পরিবর্তন করুন।",
      menuLabelEn: "Top Right Header",
      menuLabelBn: "উপরে ডান পাশ",
      anchor: "header-right",
    },
  ],
  guardian: [
    {
      titleEn: "Your Linked Children's Portal",
      titleBn: "অভিভাবক পোর্টালে স্বাগতম",
      descEn: "Use the left sidebar to check Attendance, Exam Results, Fee Receipts, and your child's Digital ID Card.",
      descBn: "বাম মেনু থেকে আপনার সন্তানের হাজিরা, পরীক্ষার ফলাফল, ফি রসিদ ও ডিজিটাল আইডি কার্ড দেখুন।",
      menuLabelEn: "Left Menu -> Guardian Portal",
      menuLabelBn: "বাম মেনু -> অভিভাবক পোর্টাল",
      anchor: "sidebar-top",
    },
  ],
  student: [
    {
      titleEn: "Learning Studio & Smart Library",
      titleBn: "লার্নিং স্টুডিও ও স্মার্ট লাইব্রেরি",
      descEn: "Use the left menu for Learning Studio study help, Smart Library PDFs & borrow tokens, and your Digital ID Card.",
      descBn: "বাম মেনু থেকে লার্নিং স্টুডিও, ডিজিটাল পিডিএফ লাইব্রেরি ও আপনার স্টুডেন্ট আইডি কার্ড ব্যবহার করুন।",
      menuLabelEn: "Left Menu -> Student Workspace",
      menuLabelBn: "বাম মেনু -> শিক্ষার্থী মেনু",
      anchor: "sidebar-top",
    },
  ],
  superadmin: [
    {
      titleEn: "Platform Owner Control Center",
      titleBn: "প্ল্যাটফর্ম ওনার কনসোল",
      descEn: "Manage all schools, subscriptions, vouchers, and support tickets directly from the left navigation.",
      descBn: "বাম মেনু থেকে সব স্কুল, সাবস্ক্রিপশন, ভাউচার ও সাপোর্ট টিকিট পরিচালনা করুন।",
      menuLabelEn: "Left Menu -> Platform Console",
      menuLabelBn: "বাম মেনু -> প্ল্যাটফর্ম কনসোল",
      anchor: "sidebar-top",
    },
  ],
};

export function tourStorageKey(role: string): string {
  return `educationos_tour_completed_v1_${role.toLowerCase()}`;
}

export default function DashboardTourGuide({
  userRole,
  open,
  onClose,
}: {
  userRole: string;
  open: boolean;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const steps = ROLE_TOURS[userRole] || ROLE_TOURS.admin;
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (open) setStepIdx(0);
  }, [open, userRole]);

  if (!open || !steps.length) return null;

  const current = steps[Math.min(stepIdx, steps.length - 1)];
  const isLast = stepIdx >= steps.length - 1;

  const finish = () => {
    try {
      window.localStorage.setItem(tourStorageKey(userRole), "1");
    } catch {
      // Ignore storage errors
    }
    onClose();
  };

  // Position anchored next to the actual sidebar / header region being explained
  const positionClass =
    current.anchor === "sidebar-top"
      ? "top-24 left-4 md:left-72"
      : current.anchor === "sidebar-mid"
      ? "top-1/3 left-4 md:left-72"
      : current.anchor === "sidebar-bottom"
      ? "bottom-12 left-4 md:left-72"
      : "top-20 right-4 sm:right-8";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="First-Time Onboarding Guide"
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[1px] pointer-events-auto"
    >
      <div
        className={`fixed ${positionClass} w-[calc(100vw-2rem)] max-w-sm rounded-2xl bg-white dark:bg-[#14171f] border border-slate-200 dark:border-white/15 shadow-2xl p-5 space-y-3 animate-in fade-in slide-in-from-left-3 duration-200`}
      >
        {/* Animated Directional Arrow Pointer */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
            {current.anchor === "header-right" ? (
              <ArrowUp size={13} className="animate-bounce" />
            ) : (
              <ArrowLeft size={13} className="animate-pulse" />
            )}
            <span>{isBn ? current.menuLabelBn : current.menuLabelEn}</span>
          </div>
          <button
            type="button"
            onClick={finish}
            aria-label="Close onboarding guide"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X size={15} />
          </button>
        </div>

        <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
          {isBn ? current.titleBn : current.titleEn}
        </h3>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {isBn ? current.descBn : current.descEn}
        </p>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/10">
          <span className="text-[11px] font-semibold text-slate-400">
            {stepIdx + 1} / {steps.length}
          </span>
          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <ChevronLeft size={13} />
                <span>{isBn ? "আগে" : "Back"}</span>
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={finish}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
              >
                <CheckCircle2 size={13} />
                <span>{isBn ? "বুঝেছি" : "Got it"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
              >
                <span>{isBn ? "পরবর্তী" : "Next"}</span>
                <ChevronRight size={13} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
