"use client";

import React, { useEffect, useState } from "react";
import { Compass, X, ChevronLeft, ChevronRight, CheckCircle2 } from "lucide-react";
import { useLanguage } from "@/components/providers";

interface TourStep {
  titleEn: string;
  titleBn: string;
  descEn: string;
  descBn: string;
  locationEn: string;
  locationBn: string;
}

const ROLE_TOURS: Record<string, TourStep[]> = {
  admin: [
    {
      titleEn: "Welcome to Your School Command Center",
      titleBn: "আপনার স্কুল কমান্ড সেন্টারে স্বাগতম",
      descEn: "Use the left sidebar to switch between Students, Admissions, Finance, Website & CMS, and Library.",
      descBn: "বাম পাশের মেনু থেকে শিক্ষার্থী, ভর্তি, হিসাবরক্ষণ, ওয়েবসাইট ও লাইব্রেরি সহজেই পরিচালনা করুন।",
      locationEn: "Sidebar Navigation",
      locationBn: "সাইডবার নেভিগেশন",
    },
    {
      titleEn: "Online Admissions & Prospectus Fees",
      titleBn: "অনলাইন ভর্তি ও ফি ব্যবস্থাপনা",
      descEn: "Review online applications, verify manual/office payments, inspect student passport photos, and issue final admission receipts.",
      descBn: "অনলাইন আবেদন যাচাই, পেমেন্ট কনফার্মেশন, শিক্ষার্থীর পাসপোর্ট ছবি এবং চূড়ান্ত ভর্তি রসিদ প্রদান করুন।",
      locationEn: "Dashboard -> Admissions",
      locationBn: "ড্যাশবোর্ড -> ভর্তি কার্যক্রম",
    },
    {
      titleEn: "Student 360, Fees History & Digital ID Cards",
      titleBn: "স্টুডেন্ট ৩৬০, ফি হিস্ট্রি ও আইডি কার্ড",
      descEn: "Open any student profile to inspect full fee payment history, receipts with passport photos, and printable Student ID cards.",
      descBn: "যেকোনো শিক্ষার্থীর প্রোফাইলে সম্পূর্ণ ফি হিস্ট্রি, ছবিযুক্ত রসিদ ও প্রিন্টযোগ্য আইডি কার্ড দেখুন।",
      locationEn: "Dashboard -> Students",
      locationBn: "ড্যাশবোর্ড -> শিক্ষার্থী তালিকা",
    },
    {
      titleEn: "Website CMS, Media Library & Smart Library",
      titleBn: "ওয়েবসাইট সিএমএস ও ডিজিটাল লাইব্রেরি",
      descEn: "Publish notices, edit/replace/delete uploaded media, manage physical books & PDFs, and issue student library tokens.",
      descBn: "নোটিশ প্রকাশ, মিডিয়া এডিট/ডিলিট এবং বই ও পিডিএফ লাইব্রেরি টোকেন পরিচালনা করুন।",
      locationEn: "Website & CMS / Library",
      locationBn: "ওয়েবসাইট / লাইব্রেরি",
    },
  ],
  teacher: [
    {
      titleEn: "Daily Attendance & Offline Sync",
      titleBn: "দৈনিক হাজিরা ও অফলাইন সিঙ্ক",
      descEn: "Mark attendance for your assigned classes even during brief internet outages — entries sync automatically when online.",
      descBn: "ইন্টারনেট না থাকলেও আপনার শ্রেণির হাজিরা নিন; সংযোগ ফিরে এলে স্বয়ংক্রিয়ভাবে সিঙ্ক হবে।",
      locationEn: "Dashboard -> Daily Attendance",
      locationBn: "ড্যাশবোর্ড -> ডিজিটাল হাজিরা",
    },
    {
      titleEn: "Voice Diary AI & Academic Routines",
      titleBn: "ভয়েস ডায়েরি ও পাঠ্যক্রম",
      descEn: "Use the top Voice Diary AI button to record lesson notes quickly and manage exam marks for your subjects.",
      descBn: "উপরের ভয়েস ডায়েরি বাটনে ক্লিক করে দ্রুত লেসন নোট তৈরি করুন এবং পরীক্ষার নম্বর দিন।",
      locationEn: "Header -> Voice Diary AI",
      locationBn: "হেডার -> ভয়েস ডায়েরি AI",
    },
    {
      titleEn: "Library Books, PDFs & Tokens",
      titleBn: "লাইব্রেরি বই, পিডিএফ ও টোকেন",
      descEn: "Upload study PDFs, track physical library copies, and issue book borrow tokens to students.",
      descBn: "পড়াশোনার পিডিএফ যোগ করুন, বইয়ের সংখ্যা দেখুন এবং শিক্ষার্থীদের লাইব্রেরি টোকেন দিন।",
      locationEn: "Dashboard -> Library",
      locationBn: "ড্যাশবোর্ড -> লাইব্রেরি",
    },
  ],
  guardian: [
    {
      titleEn: "Your Linked Children's Academic Hub",
      titleBn: "আপনার সন্তানের একাডেমিক পোর্টাল",
      descEn: "View attendance, exam results, notices, and verified fee payment history strictly for your linked children.",
      descBn: "শুধুমাত্র আপনার যুক্ত সন্তানের হাজিরা, পরীক্ষার ফলাফল, নোটিশ ও ফি পরিশোধের ইতিহাস দেখুন।",
      locationEn: "Guardian Dashboard",
      locationBn: "অভিভাবক ড্যাশবোর্ড",
    },
    {
      titleEn: "Digital Student ID Card & Receipts",
      titleBn: "ডিজিটাল স্টুডেন্ট আইডি কার্ড ও রসিদ",
      descEn: "Access and print your child's official Student ID card and download verified fee receipts anytime.",
      descBn: "যেকোনো সময় আপনার সন্তানের অফিসিয়াল স্টুডেন্ট আইডি কার্ড ও ফি রসিদ প্রিন্ট করুন।",
      locationEn: "Profile / Finance",
      locationBn: "প্রোফাইল / ফি হিসাব",
    },
  ],
  student: [
    {
      titleEn: "Welcome to Your Learning Workspace",
      titleBn: "আপনার লার্নিং ওয়ার্কস্পেসে স্বাগতম",
      descEn: "Explore Learning Studio for syllabus-aligned study help, check your class routine, and view your Digital Student ID Card.",
      descBn: "লার্নিং স্টুডিওতে পড়াশোনার সহায়তা নিন, ক্লাস রুটিন দেখুন এবং আপনার ডিজিটাল আইডি কার্ড সংরক্ষণ করুন।",
      locationEn: "Learning Studio & Profile",
      locationBn: "লার্নিং স্টুডিও ও প্রোফাইল",
    },
    {
      titleEn: "Digital PDF Library & Borrow Tokens",
      titleBn: "ডিজিটাল পিডিএফ লাইব্রেরি ও টোকেন",
      descEn: "Open the Library menu to read school-approved PDFs and track your active physical book borrow tokens.",
      descBn: "লাইব্রেরি মেনু থেকে স্কুলের অনুমোদিত পিডিএফ পড়ুন এবং আপনার বই ধার নেওয়ার টোকেন দেখুন।",
      locationEn: "Dashboard -> Library",
      locationBn: "ড্যাশবোর্ড -> লাইব্রেরি",
    },
  ],
  superadmin: [
    {
      titleEn: "Platform Owner Control Center",
      titleBn: "প্ল্যাটফর্ম ওনার কন্ট্রোল সেন্টার",
      descEn: "Monitor all schools, subscriptions, promotions & owner vouchers, support tickets, and security alerts in one console.",
      descBn: "সব স্কুল, সাবস্ক্রিপশন, ভাউচার, সাপোর্ট টিকিট ও সিকিউরিটি অ্যালার্ট এক জায়গা থেকে পরিচালনা করুন।",
      locationEn: "Dashboard -> Platform Console",
      locationBn: "ড্যাশবোর্ড -> প্ল্যাটফর্ম কনসোল",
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="EducationOS Guided Tour"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-[#173B67] to-[#285C91] text-white flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold">
            <Compass size={16} className="text-[#F6D78F]" />
            <span>
              {isBn ? "গাইডেড ট্যুর" : "Quick System Tour"} &bull; {stepIdx + 1}/{steps.length}
            </span>
          </div>
          <button
            type="button"
            onClick={finish}
            aria-label="Skip guided tour"
            className="p-1 rounded-lg hover:bg-white/15 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/30">
            {isBn ? current.locationBn : current.locationEn}
          </span>

          <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
            {isBn ? current.titleBn : current.titleEn}
          </h3>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {isBn ? current.descBn : current.descEn}
          </p>

          {/* Progress Dots */}
          <div className="flex items-center gap-1.5 pt-1">
            {steps.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === stepIdx ? "w-6 bg-indigo-600" : "w-1.5 bg-slate-200 dark:bg-slate-700"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={finish}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              {isBn ? "এড়িয়ে যান" : "Skip tour"}
            </button>

            <div className="flex items-center gap-2">
              {stepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
                >
                  <ChevronLeft size={14} />
                  <span>{isBn ? "পূর্ববর্তী" : "Back"}</span>
                </button>
              )}

              {isLast ? (
                <button
                  type="button"
                  onClick={finish}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm"
                >
                  <CheckCircle2 size={14} />
                  <span>{isBn ? "শুরু করুন" : "Get Started"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm"
                >
                  <span>{isBn ? "পরবর্তী" : "Next"}</span>
                  <ChevronRight size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
