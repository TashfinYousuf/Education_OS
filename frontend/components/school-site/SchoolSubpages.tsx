"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Pin,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { useLanguage } from "@/components/providers";
import { resolveApiUrl } from "@/lib/api-client";
import {
  buildWhatsAppHref,
  formatPublicDate,
  isValidBangladeshiPhone,
  sanitizeSafeHttpUrl,
  trackSchoolConversion,
  type PublicAcademicsData,
  type PublicGalleryAlbum,
  type PublicNoticeItem,
  type PublicSiteBootstrap,
  type PublicTeacherProfile,
} from "@/lib/website-api";
import { useSchoolSiteContext } from "@/components/school-site/SchoolSiteContext";
import AdmissionFeeCalculator from "@/components/school-site/AdmissionFeeCalculator";

function isApprovedPublicCopy(text?: string | null): boolean {
  const s = (text || "").trim();
  if (!s) return false;
  if (s.startsWith("[Pending") || s.startsWith("[প্রশাসনিক অনুমোদনের অপেক্ষায়]")) return false;
  return true;
}

/* ============================================================================
 * 1. ABOUT PAGE VIEW
 * ========================================================================== */
export function SchoolAboutView({ site }: { site: PublicSiteBootstrap }) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { href } = useSchoolSiteContext(site.slug);
  const brand = site.brand_identity || {};
  const about = site.about_sections || {};
  const schoolName = (isBn && brand.school_name_bn) || brand.school_name || "";

  const values: any[] = Array.isArray(about.core_values) ? about.core_values : [];
  const leadership: any[] = Array.isArray(about.leadership) ? about.leadership : [];

  const missionText = (isBn ? about.mission_bn || about.mission_en : about.mission_en) || "";
  const visionText = (isBn ? about.vision_bn || about.vision_en : about.vision_en) || "";
  const philosophyText =
    (isBn ? about.philosophy_bn || about.philosophy_en : about.philosophy_en) || "";
  const historyText = (isBn ? about.history_bn || about.history_en : about.history_en) || "";

  const hasMissionOrVision =
    isApprovedPublicCopy(missionText) || isApprovedPublicCopy(visionText);
  const hasPhilosophyOrHistory =
    isApprovedPublicCopy(philosophyText) || isApprovedPublicCopy(historyText);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-3 border-b border-[#173B67]/10 pb-8">
        <p className="text-xs font-bold uppercase tracking-widest text-[#477C68]">
          {isBn ? "প্রতিষ্ঠান পরিচিতি" : "About the Institution"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">{schoolName}</h1>
        <p className="text-base text-[#173B67]/80 leading-relaxed max-w-3xl">
          {isBn ? about.overview_bn || about.overview_en : about.overview_en}
        </p>
        <div className="flex flex-wrap gap-2 pt-3">
          <Link href={href("/mission-vision")} className="px-3.5 py-1.5 rounded-lg bg-[#173B67] text-white text-xs font-semibold">
            {isBn ? "লক্ষ্য ও রূপকল্প" : "Mission & Vision"}
          </Link>
          <Link href={href("/principal-message")} className="px-3.5 py-1.5 rounded-lg bg-white border border-[#173B67]/15 text-xs font-semibold">
            {isBn ? "অধ্যক্ষের বার্তা" : "Principal's Message"}
          </Link>
          <Link href={href("/administration")} className="px-3.5 py-1.5 rounded-lg bg-white border border-[#173B67]/15 text-xs font-semibold">
            {isBn ? "প্রশাসন ও নেতৃত্ব" : "Administration"}
          </Link>
        </div>
      </div>

      {hasMissionOrVision && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {isApprovedPublicCopy(missionText) && (
            <div className="rounded-2xl bg-white border border-[#173B67]/10 p-6 space-y-2">
              <h2 className="text-lg font-bold text-[#173B67]">
                {isBn ? "আমাদের লক্ষ্য (Mission)" : "Mission"}
              </h2>
              <p className="text-sm text-[#173B67]/80 leading-relaxed">{missionText}</p>
            </div>
          )}
          {isApprovedPublicCopy(visionText) && (
            <div className="rounded-2xl bg-white border border-[#173B67]/10 p-6 space-y-2">
              <h2 className="text-lg font-bold text-[#173B67]">
                {isBn ? "আমাদের রূপকল্প (Vision)" : "Vision"}
              </h2>
              <p className="text-sm text-[#173B67]/80 leading-relaxed">{visionText}</p>
            </div>
          )}
        </div>
      )}

      {hasPhilosophyOrHistory && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {isApprovedPublicCopy(philosophyText) && (
            <div className="rounded-2xl bg-white border border-[#173B67]/10 p-6 space-y-2">
              <h2 className="text-lg font-bold text-[#173B67]">
                {isBn ? "শিক্ষা দর্শন" : "Educational Philosophy"}
              </h2>
              <p className="text-sm text-[#173B67]/80 leading-relaxed">{philosophyText}</p>
            </div>
          )}
          {isApprovedPublicCopy(historyText) && (
            <div className="rounded-2xl bg-white border border-[#173B67]/10 p-6 space-y-2">
              <h2 className="text-lg font-bold text-[#173B67]">
                {isBn ? "প্রাতিষ্ঠানিক ইতিহাস" : "Institutional History"}
              </h2>
              <p className="text-sm text-[#173B67]/80 leading-relaxed">{historyText}</p>
            </div>
          )}
        </div>
      )}

      {values.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-2xl font-bold text-[#173B67]">{isBn ? "মূল্যবোধ" : "Core Values"}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {values.map((v, idx) => (
              <div key={idx} className="rounded-xl bg-[#EEF4F9] text-[#173B67] p-5 border border-[#E5E9EF] border-t-4 border-t-[#D9A441]">
                <div className="font-bold text-base">
                  {isBn ? v.title_bn || v.title_en : v.title_en}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-2xl bg-white border border-[#173B67]/10 p-6 space-y-4">
        <h2 className="text-xl font-bold text-[#173B67]">
          {isBn ? "প্রতিষ্ঠান পরিচালনা ও নেতৃত্ব" : "School Leadership"}
        </h2>
        {leadership.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {leadership.map((l, idx) => (
              <div key={idx} className="rounded-xl border border-[#173B67]/10 p-4">
                <div className="font-bold text-[#173B67]">{l.name}</div>
                <div className="text-xs text-[#477C68] font-semibold">{l.role}</div>
                {l.message && <p className="text-xs text-[#173B67]/75 mt-2">{l.message}</p>}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#173B67]/70">
            {isBn
              ? "প্রতিষ্ঠানের নেতৃত্ব ও পরিচালনা পর্ষদের অনুমোদিত তথ্য প্রশাসনিক যাচাই শেষে প্রকাশিত হবে।"
              : "Verified leadership profiles will be displayed here once approved by school administration."}
          </p>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. ACADEMICS PAGE VIEW
 * ========================================================================== */
export function SchoolAcademicsView({
  site,
  academicsData,
}: {
  site: PublicSiteBootstrap;
  academicsData: PublicAcademicsData | null;
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { href } = useSchoolSiteContext(site.slug);
  const sec = academicsData?.academics_sections || site.academics_sections || {};
  const programs: any[] = Array.isArray(sec.class_programs) ? sec.class_programs : [];
  const gradeLevels = useMemo(() => {
    const raw = academicsData?.grade_levels || [];
    const seen = new Set<string>();
    return raw.filter((g) => {
      const hasDetails = (g.subjects && g.subjects.length > 0) || Boolean(g.description?.trim());
      if (!hasDetails) return false;
      const key = g.name.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [academicsData]);
  const routines = academicsData?.routines || [];

  const [selectedClass, setSelectedClass] = useState<string>("ALL");
  const routineClasses = useMemo(
    () => Array.from(new Set(routines.map((r) => r.class_name))),
    [routines]
  );
  const filteredRoutines =
    selectedClass === "ALL" ? routines : routines.filter((r) => r.class_name === selectedClass);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="space-y-3 border-b border-[#173B67]/10 pb-8">
        <p className="text-xs font-bold uppercase tracking-widest text-[#477C68]">
          {isBn ? "একাডেমিক কার্যক্রম" : "Academics & Curriculum"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? "শ্রেণিভিত্তিক শিক্ষা ও রুটিন" : "Class-Wise Academic Programs & Routines"}
        </h1>
        <p className="text-sm sm:text-base text-[#173B67]/80 max-w-3xl leading-relaxed">
          {isBn ? sec.overview_bn || sec.overview_en : sec.overview_en}
        </p>
        <div className="flex flex-wrap gap-2 pt-3">
          <Link href={href("/programs")} className="px-3.5 py-1.5 rounded-lg bg-[#173B67] text-white text-xs font-semibold">
            {isBn ? "প্রোগ্রামসমূহ" : "Programs"}
          </Link>
          <Link href={href("/class-routine")} className="px-3.5 py-1.5 rounded-lg bg-white border border-[#173B67]/15 text-xs font-semibold">
            {isBn ? "ক্লাস রুটিন" : "Class Routine"}
          </Link>
          <Link href={href("/exam-schedule")} className="px-3.5 py-1.5 rounded-lg bg-white border border-[#173B67]/15 text-xs font-semibold">
            {isBn ? "পরীক্ষার সময়সূচি" : "Exam Schedule"}
          </Link>
          <Link href={href("/marks-distribution")} className="px-3.5 py-1.5 rounded-lg bg-white border border-[#173B67]/15 text-xs font-semibold">
            {isBn ? "নম্বর বণ্টন" : "Marks Distribution"}
          </Link>
        </div>
      </div>

      {/* Class Programs */}
      <section className="space-y-5">
        <h2 className="text-2xl font-bold text-[#173B67]">
          {isBn ? "শ্রেণিসমূহ" : "Classes Offered"}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {programs.map((p, idx) => (
            <div key={idx} className="rounded-2xl bg-white border border-[#173B67]/10 p-5 space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#FAF9F5] text-[#477C68]">
                {p.stage}
              </span>
              <h3 className="font-bold text-lg text-[#173B67]">
                {isBn && p.name_bn ? p.name_bn : p.class_name}
              </h3>
              <p className="text-xs text-[#173B67]/75 leading-relaxed">
                {isBn && p.summary_bn ? p.summary_bn : p.summary_en}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Curriculum & Subjects from Education OS DB */}
      {gradeLevels.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-2xl font-bold text-[#173B67]">
            {isBn ? "পাঠ্যক্রম ও বিষয়সমূহ" : "Curriculum & Subjects (Synced from Education OS)"}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {gradeLevels.map((g) => (
              <div key={g.id} className="rounded-2xl bg-white border border-[#173B67]/10 p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base text-[#173B67]">{g.name}</h3>
                  {g.academic_year && (
                    <span className="text-xs text-[#173B67]/60 font-mono">{g.academic_year}</span>
                  )}
                </div>
                {g.description && <p className="text-xs text-[#173B67]/70">{g.description}</p>}
                {g.subjects.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {g.subjects.map((s) => (
                      <span
                        key={s.id}
                        className="px-2.5 py-1 rounded-md bg-[#FAF9F5] border border-[#173B67]/10 text-xs font-medium text-[#173B67]"
                      >
                        {s.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Live Class Routine Table */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold text-[#173B67]">
            {isBn ? "ক্লাস রুটিন" : "Class Routine"}
          </h2>
          {routineClasses.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedClass("ALL")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  selectedClass === "ALL" ? "bg-[#173B67] text-white" : "bg-white border border-[#173B67]/15"
                }`}
              >
                {isBn ? "সকল শ্রেণি" : "All Classes"}
              </button>
              {routineClasses.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setSelectedClass(cls)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    selectedClass === cls ? "bg-[#173B67] text-white" : "bg-white border border-[#173B67]/15"
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredRoutines.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#173B67]/10 p-6 text-sm text-[#173B67]/70">
            {isBn
              ? "ক্লাস রুটিন এডুকেশন ওএস ড্যাশবোর্ড থেকে প্রকাশিত হলে এখানে দেখা যাবে।"
              : "Class routines published in Education OS appear here automatically."}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#173B67]/10 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#173B67] text-[#FAF9F5] text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">{isBn ? "শ্রেণি" : "Class"}</th>
                  <th className="px-4 py-3">{isBn ? "বার" : "Day"}</th>
                  <th className="px-4 py-3">{isBn ? "পিরিয়ড" : "Period"}</th>
                  <th className="px-4 py-3">{isBn ? "সময়" : "Time"}</th>
                  <th className="px-4 py-3">{isBn ? "বিষয়" : "Subject"}</th>
                  <th className="px-4 py-3">{isBn ? "কক্ষ" : "Room"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#173B67]/10">
                {filteredRoutines.map((r) => (
                  <tr key={r.id} className="hover:bg-[#FAF9F5]/70">
                    <td className="px-4 py-3 font-semibold">{r.class_name}</td>
                    <td className="px-4 py-3">{r.day_of_week}</td>
                    <td className="px-4 py-3">{r.period_number}</td>
                    <td className="px-4 py-3 font-mono text-xs">{r.start_time} – {r.end_time}</td>
                    <td className="px-4 py-3 font-semibold text-[#477C68]">{r.subject}</td>
                    <td className="px-4 py-3 text-xs text-[#173B67]/70">{r.room_number || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

/* ============================================================================
 * 3. ADMISSIONS PAGE VIEW (Inquiry Form + Status Tracker)
 * ========================================================================== */
export function SchoolAdmissionsView({ site }: { site: PublicSiteBootstrap }) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { href } = useSchoolSiteContext(site.slug);
  const brand = site.brand_identity || {};
  const adm = site.admission_sections || {};
  const classes: string[] = Array.isArray(adm.eligible_classes) && adm.eligible_classes.length > 0
    ? adm.eligible_classes
    : ["Play Group", "Nursery", "KG", "Class 1", "Class 2", "Class 3", "Class 4", "Class 5"];
  const requirements: any[] = Array.isArray(adm.requirements) ? adm.requirements : [];
  const analyticsEnabled = Boolean(brand.analytics_enabled);
  const schoolName = (isBn && brand.school_name_bn) || brand.school_name || "";
  const whatsappHref = buildWhatsAppHref(
    brand.whatsapp_phone || brand.primary_phone,
    isBn
      ? `আসসালামু আলাইকুম, ${schoolName}-এর ভর্তি ২০২৬–২৭ সম্পর্কে তথ্য জানতে চাই।`
      : `Hello, I would like admission information for ${schoolName} (Session ${brand.academic_session || "2026-27"}).`
  );

  const [guardianName, setGuardianName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [studentName, setStudentName] = useState("");
  const [intendedClass, setIntendedClass] = useState(classes[0] || "Play Group");
  const [previousSchool, setPreviousSchool] = useState("");
  const [inquiryMessage, setInquiryMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [websiteHp, setWebsiteHp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<{
    lead_reference: string;
    status: string;
    message: string;
    is_duplicate?: boolean;
  } | null>(null);

  // Status tracker state
  const [trackRef, setTrackRef] = useState("");
  const [trackPhone4, setTrackPhone4] = useState("");
  const [tracking, setTracking] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackResult, setTrackResult] = useState<any | null>(null);

  async function handleInquirySubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessResult(null);

    if (!isValidBangladeshiPhone(contactNumber)) {
      setErrorMsg(
        isBn
          ? "সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।"
          : "Please enter a valid 11-digit Bangladeshi mobile number (e.g. 017XXXXXXXX)."
      );
      return;
    }
    if (whatsappNumber.trim() && !isValidBangladeshiPhone(whatsappNumber)) {
      setErrorMsg(
        isBn
          ? "হোয়াটসঅ্যাপ নম্বরটি সঠিক বাংলাদেশি মোবাইল নম্বর হতে হবে।"
          : "WhatsApp number must be a valid 11-digit Bangladeshi mobile number."
      );
      return;
    }
    if (!consent) {
      setErrorMsg(
        isBn
          ? "ভর্তি অনুসন্ধান জমা দিতে যোগাযোগের সম্মতি প্রদান করা আবশ্যক।"
          : "Please provide explicit consent to be contacted by the admissions office."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(resolveApiUrl("/api/v1/public/site/inquiries"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: site.slug,
          guardian_name: guardianName.trim(),
          contact_number: contactNumber.trim(),
          whatsapp_number: whatsappNumber.trim() || null,
          student_name: studentName.trim(),
          intended_class: intendedClass,
          previous_school: previousSchool.trim() || null,
          inquiry_message: inquiryMessage.trim() || null,
          consent_to_contact: consent,
          website_hp: websiteHp,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const detail =
          typeof data?.detail === "string"
            ? data.detail
            : Array.isArray(data?.detail)
            ? data.detail.map((d: any) => d.msg).join(", ")
            : "Unable to submit admission inquiry.";
        throw new Error(detail);
      }
      setSuccessResult(data);
      trackSchoolConversion(
        "admission_inquiry_submitted",
        { intended_class: intendedClass, lead_reference: data.lead_reference },
        analyticsEnabled
      );
      setGuardianName("");
      setContactNumber("");
      setWhatsappNumber("");
      setStudentName("");
      setPreviousSchool("");
      setInquiryMessage("");
      setConsent(false);
    } catch (err: any) {
      setErrorMsg(err?.message || "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTrackSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTrackError(null);
    setTrackResult(null);
    setTracking(true);
    try {
      const params = new URLSearchParams({
        slug: site.slug,
        application_number: trackRef.trim(),
        phone_last4: trackPhone4.trim(),
      });
      const res = await fetch(resolveApiUrl(`/api/v1/public/site/admissions/track?${params.toString()}`));
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.detail || "No matching record found.");
      }
      setTrackResult(data);
    } catch (err: any) {
      setTrackError(err?.message || "Unable to locate status.");
    } finally {
      setTracking(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      {/* Live Admission & Session Fee Calculator (above poster so guardians calculate first) */}
      <AdmissionFeeCalculator site={site} />

      {/* Official Admission Poster & Eye-Catching Online Application Banner */}
      {(brand as unknown as Record<string, string | null | undefined>).admission_poster_url && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 sm:p-6 shadow-sm grid lg:grid-cols-5 gap-6 items-center">
          <div className="lg:col-span-2 overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10 bg-[#0e2a4d]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={(brand as unknown as Record<string, string>).admission_poster_url}
              alt={`${schoolName} Admission Poster`}
              className="w-full h-auto object-contain"
            />
          </div>
          <div className="lg:col-span-3 space-y-4">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-[#D9A441]/20 text-[#173B67] dark:text-[#F6D78F]">
              {isBn ? "অনলাইন ভর্তি আবেদন চলছে" : "Online Admissions Open"}
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#173B67] dark:text-white tracking-tight">
              {isBn ? "আপনার সন্তানের ভর্তি আবেদন এখনই অনলাইনে সম্পন্ন করুন" : "Complete Your Child's Online Admission Application"}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {isBn
                ? "অনলাইনে আবেদন করে তাৎক্ষণিক অস্থায়ী ভর্তি রসিদ, স্বচ্ছ ফি হিসাব এবং অনলাইন ছাড়ের সুবিধা পান।"
                : "Apply online in minutes to view the official class-wise fee breakdown, online discount eligibility, and receive your instant provisional receipt."}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href={href("/admissions/apply")}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#D9A441] hover:bg-[#e5b352] text-[#0f2645] text-sm font-extrabold shadow-md transition-colors"
              >
                <span>{isBn ? "অনলাইনে আবেদন করুন" : "Apply Online Now"}</span>
                <ArrowRight size={16} />
              </Link>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#477C68] hover:bg-[#3c6a58] text-white text-sm font-bold transition-colors"
                >
                  <MessageCircle size={16} />
                  <span>{isBn ? "হোয়াটসঅ্যাপ হেল্প" : "WhatsApp Help"}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Header Banner */}
      <div className="rounded-3xl bg-[#173B67] text-[#FAF9F5] p-8 sm:p-10 space-y-4 border-b-4 border-[#D9A441]">
        <span className="inline-block px-3 py-1 rounded-full bg-[#D9A441]/20 text-[#F3CF7A] text-xs font-bold">
          {isBn ? adm.session_label_bn || adm.session_label : adm.session_label}
        </span>
        <h1 className="text-3xl sm:text-4xl font-bold text-white">
          {isBn ? "ভর্তি তথ্য ও অনলাইন অনুসন্ধান" : "Admissions Information & Inquiry"}
        </h1>
        {(adm.discount_waiver_notice_en || adm.discount_waiver_notice_bn) && (
          <p className="text-sm sm:text-base text-[#D1FAE5] bg-[#477C68]/30 border border-[#34D399]/30 rounded-xl p-4 max-w-3xl">
            {isBn && adm.discount_waiver_notice_bn
              ? adm.discount_waiver_notice_bn
              : adm.discount_waiver_notice_en}
          </p>
        )}
        <p className="text-xs text-[#FAF9F5]/70 max-w-3xl">
          {isBn && adm.fee_disclosure_note_bn ? adm.fee_disclosure_note_bn : adm.fee_disclosure_note_en}
        </p>

        {/* Direct Conversion Action Strip */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          {brand.primary_phone && (
            <a
              href={`tel:${brand.primary_phone}`}
              onClick={() => trackSchoolConversion("phone_click", { surface: "admissions_banner" }, analyticsEnabled)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D9A441] hover:bg-[#C69232] text-[#173B67] text-xs sm:text-sm font-bold transition-colors"
            >
              <Phone size={15} />
              <span>
                {isBn ? `সরাসরি কল: ${brand.primary_phone}` : `Call Admissions Office: ${brand.primary_phone}`}
              </span>
            </a>
          )}
          {whatsappHref && (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackSchoolConversion("whatsapp_click", { surface: "admissions_banner" }, analyticsEnabled)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#477C68] hover:bg-[#3B6857] text-white text-xs sm:text-sm font-semibold border border-white/15 transition-colors"
            >
              <MessageCircle size={15} />
              <span>
                {isBn
                  ? `হোয়াটসঅ্যাপ ভর্তি হেল্প: ${brand.whatsapp_phone || brand.primary_phone}`
                  : `WhatsApp Inquiry (${brand.whatsapp_phone || brand.primary_phone})`}
              </span>
            </a>
          )}
          <Link
            href={href("/admissions/apply")}
            onClick={() => trackSchoolConversion("admission_application_start", { surface: "admissions_banner" }, analyticsEnabled)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D9A441] hover:bg-[#C69232] text-[#173B67] text-xs sm:text-sm font-extrabold transition-colors"
          >
            <ClipboardCheck size={15} />
            <span>{isBn ? "অনলাইনে পূর্ণ ভর্তি আবেদন করুন" : "Apply Online — Full Application"}</span>
            <ArrowRight size={14} />
          </Link>
          <Link
            href={href("/fee-structure")}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs sm:text-sm font-semibold border border-white/20 transition-colors"
          >
            <span>{isBn ? "ফি কাঠামো দেখুন" : "View Fee Structure"}</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Admission Inquiry Form */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-[#173B67]/10 p-6 sm:p-8 shadow-sm space-y-6">
          <div>
            <h2 className="text-xl font-bold text-[#173B67]">
              {isBn ? "ভর্তি অনুসন্ধান ফর্ম" : "Admission Inquiry Form"}
            </h2>
            <p className="text-xs text-[#173B67]/70 mt-1">
              {isBn
                ? "এটি একটি ভর্তি অনুসন্ধান ফর্ম; জমা দেওয়ার পর আমাদের ভর্তি অফিস আপনার সাথে যোগাযোগ করবে।"
                : "Submitting this inquiry connects you with our admissions desk; it is an inquiry and not a finalized admission."}
            </p>
          </div>

          {successResult && (
            <div className="rounded-xl bg-[#477C68]/10 border border-[#477C68]/30 p-4 space-y-1.5 text-sm text-[#173B67]">
              <div className="flex items-center gap-2 font-bold text-[#477C68]">
                <CheckCircle2 size={18} />
                <span>
                  {isBn ? "আপনার ভর্তি অনুসন্ধান গৃহীত হয়েছে" : "Admission Inquiry Received"}
                </span>
              </div>
              <p className="text-xs">{successResult.message}</p>
              <p className="text-xs font-mono font-bold">
                {isBn ? "রেফারেন্স নম্বর:" : "Reference Number:"} {successResult.lead_reference}
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-[#B83A3A]/10 border border-[#B83A3A]/30 p-3.5 text-xs font-medium text-[#B83A3A] flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleInquirySubmit} className="space-y-4">
            {/* Hidden anti-spam honeypot */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={websiteHp}
              onChange={(e) => setWebsiteHp(e.target.value)}
              className="hidden"
              aria-hidden="true"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="lead-guardian-name" className="block text-xs font-bold text-[#173B67] mb-1">
                  {isBn ? "অভিভাবকের নাম *" : "Guardian Name *"}
                </label>
                <input
                  id="lead-guardian-name"
                  required
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  className="w-full rounded-xl border border-[#173B67]/20 bg-[#FAF9F5]/60 px-3.5 py-2.5 text-sm focus:border-[#477C68] outline-none"
                />
              </div>
              <div>
                <label htmlFor="lead-student-name" className="block text-xs font-bold text-[#173B67] mb-1">
                  {isBn ? "শিক্ষার্থীর নাম *" : "Student Name *"}
                </label>
                <input
                  id="lead-student-name"
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  className="w-full rounded-xl border border-[#173B67]/20 bg-[#FAF9F5]/60 px-3.5 py-2.5 text-sm focus:border-[#477C68] outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="lead-contact-number" className="block text-xs font-bold text-[#173B67] mb-1">
                  {isBn ? "মোবাইল নম্বর (বাংলাদেশ) *" : "Contact Number (BD) *"}
                </label>
                <input
                  id="lead-contact-number"
                  required
                  type="tel"
                  placeholder="01XXXXXXXXX"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  className="w-full rounded-xl border border-[#173B67]/20 bg-[#FAF9F5]/60 px-3.5 py-2.5 text-sm focus:border-[#477C68] outline-none"
                />
              </div>
              <div>
                <label htmlFor="lead-whatsapp-number" className="block text-xs font-bold text-[#173B67] mb-1">
                  {isBn ? "হোয়াটসঅ্যাপ নম্বর (ঐচ্ছিক)" : "WhatsApp Number (Optional)"}
                </label>
                <input
                  id="lead-whatsapp-number"
                  type="tel"
                  placeholder="01XXXXXXXXX"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  className="w-full rounded-xl border border-[#173B67]/20 bg-[#FAF9F5]/60 px-3.5 py-2.5 text-sm focus:border-[#477C68] outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="lead-intended-class" className="block text-xs font-bold text-[#173B67] mb-1">
                  {isBn ? "ভর্তি ইচ্ছুক শ্রেণি *" : "Intended Class *"}
                </label>
                <select
                  id="lead-intended-class"
                  value={intendedClass}
                  onChange={(e) => setIntendedClass(e.target.value)}
                  className="w-full rounded-xl border border-[#173B67]/20 bg-[#FAF9F5]/60 px-3.5 py-2.5 text-sm focus:border-[#477C68] outline-none"
                >
                  {classes.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="lead-previous-school" className="block text-xs font-bold text-[#173B67] mb-1">
                  {isBn ? "পূর্ববর্তী স্কুল (ঐচ্ছিক)" : "Previous School (Optional)"}
                </label>
                <input
                  id="lead-previous-school"
                  value={previousSchool}
                  onChange={(e) => setPreviousSchool(e.target.value)}
                  className="w-full rounded-xl border border-[#173B67]/20 bg-[#FAF9F5]/60 px-3.5 py-2.5 text-sm focus:border-[#477C68] outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="lead-inquiry-message" className="block text-xs font-bold text-[#173B67] mb-1">
                {isBn ? "বার্তা বা প্রশ্ন (ঐচ্ছিক)" : "Inquiry Message (Optional)"}
              </label>
              <textarea
                id="lead-inquiry-message"
                rows={3}
                value={inquiryMessage}
                onChange={(e) => setInquiryMessage(e.target.value)}
                className="w-full rounded-xl border border-[#173B67]/20 bg-[#FAF9F5]/60 px-3.5 py-2.5 text-sm focus:border-[#477C68] outline-none"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#173B67]/80 cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 rounded border-[#173B67]/30"
              />
              <span>
                {isBn
                  ? "আমি ভর্তি সংক্রান্ত তথ্য ও পরামর্শের জন্য স্কুল কর্তৃপক্ষকে ফোন বা হোয়াটসঅ্যাপে যোগাযোগ করার সম্মতি প্রদান করছি।"
                  : "I consent to the school admissions office contacting me by phone or WhatsApp regarding this inquiry."}
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto px-7 py-3 rounded-xl bg-[#477C68] hover:bg-[#3B6857] text-white font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
              <span>{isBn ? "অনুসন্ধান জমা দিন" : "Submit Admission Inquiry"}</span>
            </button>
          </form>
        </div>

        {/* Requirements + Status Tracker */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl bg-white border border-[#173B67]/10 p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#173B67]">
              {isBn ? "ভর্তির প্রয়োজনীয় কাগজপত্র" : "Required Documents"}
            </h2>
            <ul className="space-y-2.5 text-sm text-[#173B67]/80">
              {requirements.map((r, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 size={16} className="text-[#477C68] shrink-0 mt-0.5" />
                  <span>{isBn && r.item_bn ? r.item_bn : r.item_en}</span>
                </li>
              ))}
            </ul>
          </div>

          <div id="track" className="rounded-2xl bg-white border border-[#173B67]/10 p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#173B67]">
              {isBn ? "আবেদন বা অনুসন্ধান ট্র্যাক করুন" : "Track Inquiry / Application Status"}
            </h2>
            <p className="text-xs text-[#173B67]/70">
              {isBn
                ? "আপনার রেফারেন্স নম্বর এবং অভিভাবকের মোবাইল নম্বরের শেষ ৪ সংখ্যা দিন।"
                : "Enter your reference number and the last 4 digits of the guardian mobile number."}
            </p>
            <form onSubmit={handleTrackSubmit} className="space-y-3">
              <div>
                <label htmlFor="track-ref" className="block text-xs font-semibold text-[#173B67] mb-1">
                  {isBn ? "রেফারেন্স নম্বর" : "Reference Number"}
                </label>
                <input
                  id="track-ref"
                  required
                  placeholder="LEAD-2026-... / ADM-2026-..."
                  value={trackRef}
                  onChange={(e) => setTrackRef(e.target.value)}
                  className="w-full rounded-xl border border-[#173B67]/20 bg-[#FAF9F5]/60 px-3.5 py-2.5 text-sm outline-none"
                />
              </div>
              <div>
                <label htmlFor="track-phone4" className="block text-xs font-semibold text-[#173B67] mb-1">
                  {isBn ? "অভিভাবকের মোবাইলের শেষ ৪ সংখ্যা" : "Last 4 digits of guardian phone"}
                </label>
                <input
                  id="track-phone4"
                  required
                  maxLength={4}
                  pattern="\d{4}"
                  placeholder={isBn ? "মোবাইলের শেষ ৪ সংখ্যা" : "Last 4 digits of phone"}
                  value={trackPhone4}
                  onChange={(e) => setTrackPhone4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  className="w-full rounded-xl border border-[#173B67]/20 bg-[#FAF9F5]/60 px-3.5 py-2.5 text-sm outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={tracking}
                className="w-full px-4 py-2.5 rounded-xl bg-[#173B67] hover:bg-[#285C91] text-white text-xs font-bold inline-flex items-center justify-center gap-2"
              >
                {tracking ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                <span>{isBn ? "অবস্থা দেখুন" : "Check Status"}</span>
              </button>
            </form>
            {trackError && <p className="text-xs text-[#B83A3A] font-medium">{trackError}</p>}
            {trackResult && (
              <div className="rounded-xl bg-[#FAF9F5] border border-[#173B67]/15 p-3.5 text-xs space-y-1">
                <div className="font-mono font-bold text-[#173B67]">{trackResult.reference_number}</div>
                <div>
                  {isBn ? "শ্রেণি:" : "Class:"} <strong>{trackResult.class_name}</strong>
                </div>
                <div>
                  {isBn ? "বর্তমান অবস্থা:" : "Current Status:"}{" "}
                  <span className="px-2 py-0.5 rounded bg-[#477C68]/15 text-[#477C68] font-bold">
                    {trackResult.status}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. NOTICE BOARD PAGE VIEW
 * ========================================================================== */
const NOTICE_CATEGORIES = [
  { id: "ALL", en: "All Notices", bn: "সকল নোটিশ" },
  { id: "GENERAL", en: "General", bn: "সাধারণ" },
  { id: "ADMISSION", en: "Admission", bn: "ভর্তি" },
  { id: "EXAMINATION", en: "Examination", bn: "পরীক্ষা" },
  { id: "HOLIDAY", en: "Holiday", bn: "ছুটি" },
  { id: "ACADEMIC", en: "Academic", bn: "একাডেমিক" },
  { id: "EVENT", en: "Event", bn: "অনুষ্ঠান" },
];

export function SchoolNoticesView({
  notices,
}: {
  notices: PublicNoticeItem[];
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { mediaUrl } = useSchoolSiteContext();
  const [category, setCategory] = useState("ALL");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    return notices.filter((n) => {
      if (category !== "ALL" && (n.category || "GENERAL").toUpperCase() !== category) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
      }
      return true;
    });
  }, [notices, category, search]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2 border-b border-[#173B67]/10 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#477C68]">
          {isBn ? "অফিশিয়াল বিজ্ঞপ্তি বোর্ড" : "Official Notice Board"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? "স্কুল নোটিশ ও ঘোষণা" : "School Notices & Circulars"}
        </h1>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
        <div className="flex flex-wrap gap-1.5">
          {NOTICE_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                category === c.id
                  ? "bg-[#173B67] text-white"
                  : "bg-white border border-[#173B67]/15 text-[#173B67] hover:bg-[#173B67]/5"
              }`}
            >
              {isBn ? c.bn : c.en}
            </button>
          ))}
        </div>
        <div className="relative md:w-72">
          <label htmlFor="public-notice-search" className="sr-only">
            {isBn ? "নোটিশ খুঁজুন" : "Search notices"}
          </label>
          <Search size={15} className="absolute left-3 top-3 text-[#173B67]/45" />
          <input
            id="public-notice-search"
            aria-label={isBn ? "নোটিশ খুঁজুন" : "Search notices"}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isBn ? "নোটিশ খুঁজুন..." : "Search notices..."}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#173B67]/15 bg-white text-sm outline-none focus:border-[#477C68]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#173B67]/10 p-10 text-center text-sm text-[#173B67]/70">
          {isBn ? "এই বিভাগে কোনো নোটিশ পাওয়া যায়নি।" : "No notices matched your filter."}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((n) => {
            const pdfHref = mediaUrl(n.attachment_url);
            return (
              <article
                key={n.id}
                className="rounded-2xl bg-white border border-[#173B67]/10 p-6 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#173B67]/5 text-[#173B67] font-bold">
                      {n.category}
                    </span>
                    {n.is_pinned && (
                      <span className="inline-flex items-center gap-1 text-[#B83A3A] font-bold">
                        <Pin size={12} /> {isBn ? "গুরুত্বপূর্ণ" : "Pinned"}
                      </span>
                    )}
                    {n.memo_no && <span className="font-mono text-[#173B67]/55">{n.memo_no}</span>}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[#173B67]/60">
                    <Calendar size={13} />
                    {formatPublicDate(n.published_at)}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-[#173B67]">{n.title}</h2>
                <p className="text-sm text-[#173B67]/80 whitespace-pre-line leading-relaxed">
                  {n.content}
                </p>
                {pdfHref && (
                  <a
                    href={pdfHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#477C68] hover:underline pt-1"
                  >
                    <FileText size={14} />
                    <span>{isBn ? "সংযুক্ত PDF ডাউনলোড করুন" : "Download PDF Attachment"}</span>
                  </a>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 5. GALLERY PAGE VIEW
 * ========================================================================== */
const GALLERY_CATEGORIES = [
  { id: "ALL", en: "All", bn: "সব" },
  { id: "CAMPUS", en: "Campus", bn: "ক্যাম্পাস" },
  { id: "CLASSROOM", en: "Classroom", bn: "শ্রেণিকক্ষ" },
  { id: "SCHOOL_EVENTS", en: "School Events", bn: "অনুষ্ঠান" },
  { id: "CULTURAL_ACTIVITIES", en: "Cultural", bn: "সাংস্কৃতিক" },
  { id: "ACADEMIC_ACTIVITIES", en: "Academic", bn: "একাডেমিক" },
  { id: "CELEBRATIONS", en: "Celebrations", bn: "উদযাপন" },
  { id: "VIDEO_GALLERY", en: "Video", bn: "ভিডিও" },
];

export function SchoolGalleryView({ albums }: { albums: PublicGalleryAlbum[] }) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { mediaUrl } = useSchoolSiteContext();
  const [cat, setCat] = useState("ALL");

  const filtered = cat === "ALL" ? albums : albums.filter((a) => a.category === cat);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2 border-b border-[#173B67]/10 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#D9A441]">
          {isBn ? "ক্যাম্পাস আলোকচিত্র" : "Institutional Media"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? "ফটো ও ভিডিও গ্যালারি" : "Campus & Classroom Gallery"}
        </h1>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {GALLERY_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCat(c.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              cat === c.id ? "bg-[#173B67] text-white" : "bg-white border border-[#173B67]/15 text-[#173B67]"
            }`}
          >
            {isBn ? c.bn : c.en}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-[#173B67]/20 p-12 text-center space-y-2">
          <ImageIcon size={32} className="mx-auto text-[#173B67]/35" />
          <p className="font-semibold text-[#173B67]">
            {isBn
              ? "এই বিভাগে এখনো কোনো অনুমোদিত অ্যালবাম প্রকাশিত হয়নি।"
              : "No approved albums have been published in this category yet."}
          </p>
          <p className="text-xs text-[#173B67]/65">
            {isBn
              ? "স্কুল প্রশাসন মিডিয়া লাইব্রেরি থেকে অনুমোদিত ছবি আপলোড করলে তা স্বয়ংক্রিয়ভাবে এখানে প্রদর্শিত হবে।"
              : "Authentic, privacy-cleared campus photos uploaded in Education OS appear here automatically."}
          </p>
        </div>
      ) : (
        <div className="space-y-10">
          {filtered.map((alb) => (
            <section key={alb.id} className="space-y-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#477C68]">
                  {alb.category.replace(/_/g, " ")}
                </span>
                <h2 className="text-2xl font-bold text-[#173B67]">
                  {isBn && alb.title_bn ? alb.title_bn : alb.title}
                </h2>
                {alb.description && <p className="text-sm text-[#173B67]/75 mt-1">{alb.description}</p>}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {(alb.items || []).map((item) => {
                  const src = mediaUrl(item.media_url);
                  return (
                    <figure
                      key={item.id}
                      className="rounded-2xl overflow-hidden bg-white border border-[#173B67]/10 shadow-sm"
                    >
                      {item.media_type === "IMAGE" && src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={src}
                          alt={item.alt_text || item.caption || alb.title}
                          loading="lazy"
                          className="w-full h-56 object-cover"
                        />
                      ) : (
                        <div className="h-56 bg-[#173B67]/5 flex items-center justify-center text-xs font-semibold text-[#477C68]">
                          <a href={src || "#"} target="_blank" rel="noopener noreferrer" className="underline">
                            {isBn ? "ভিডিও দেখুন" : "Open Video"}
                          </a>
                        </div>
                      )}
                      {(item.caption || item.caption_bn) && (
                        <figcaption className="p-3.5 text-xs text-[#173B67]/80">
                          {isBn && item.caption_bn ? item.caption_bn : item.caption}
                        </figcaption>
                      )}
                    </figure>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 6. TEACHERS DIRECTORY VIEW
 * ========================================================================== */
export function SchoolTeachersView({ teachers }: { teachers: PublicTeacherProfile[] }) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { mediaUrl } = useSchoolSiteContext();

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2 border-b border-[#173B67]/10 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#477C68]">
          {isBn ? "শিক্ষক ও স্টাফ পরিচিতি" : "Faculty & Staff"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? "আমাদের শিক্ষকমণ্ডলী" : "Verified Teacher & Staff Directory"}
        </h1>
      </div>

      {teachers.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#173B67]/10 p-10 text-center space-y-2">
          <Users size={30} className="mx-auto text-[#173B67]/35" />
          <p className="font-semibold text-[#173B67]">
            {isBn
              ? "শিক্ষকদের অনুমোদিত তালিকা হালনাগাদ প্রক্রিয়াধীন রয়েছে।"
              : "Teacher directory profiles are currently being verified by school administration."}
          </p>
          <p className="text-xs text-[#173B67]/65">
            {isBn
              ? "কেবলমাত্র স্কুল প্রশাসন কর্তৃক অনুমোদিত শিক্ষক প্রোফাইল এখানে প্রকাশিত হয়।"
              : "Only administrator-approved public faculty profiles are published here."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {teachers.map((t) => {
            const photo = mediaUrl(t.photo_url);
            return (
              <div
                key={t.id}
                className="rounded-2xl bg-white border border-[#173B67]/10 p-6 space-y-4 shadow-sm"
              >
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full bg-[#173B67] text-[#F3CF7A] flex items-center justify-center font-bold text-lg overflow-hidden shrink-0">
                    {photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={photo} alt={t.full_name} className="w-full h-full object-cover" />
                    ) : (
                      t.full_name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-bold text-base text-[#173B67] truncate">
                      {isBn && t.name_bn ? t.name_bn : t.full_name}
                    </h2>
                    <div className="text-xs font-semibold text-[#477C68]">
                      {t.designation || (isBn ? "শিক্ষক" : "Educator")}
                    </div>
                    {t.subjects_taught && (
                      <div className="text-xs text-[#173B67]/65 truncate mt-0.5">{t.subjects_taught}</div>
                    )}
                  </div>
                </div>
                {t.bio && <p className="text-xs text-[#173B67]/80 leading-relaxed">{t.bio}</p>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 7. CONTACT & STUDENT/PARENT CORNER VIEW
 * ========================================================================== */
export function SchoolContactView({ site }: { site: PublicSiteBootstrap }) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const brand = site.brand_identity || {};
  const schoolName = brand.school_name || "Institutional Website";
  const configuredMapLink = sanitizeSafeHttpUrl(brand.map_link);
  const mapLink =
    site.slug === "kidsshine"
      ? "https://www.google.com/maps/dir/?api=1&destination=23.4589905%2C91.1786901"
      : configuredMapLink ||
        (brand.google_place_id
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(schoolName)}&query_place_id=${encodeURIComponent(String(brand.google_place_id))}`
          : brand.address || brand.address_bn
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${schoolName}, ${brand.address || brand.address_bn}, Bangladesh`)}`
            : null);
  const whatsappHref = buildWhatsAppHref(brand.whatsapp_phone || brand.primary_phone);
  const analyticsEnabled = Boolean(brand.analytics_enabled);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="space-y-2 border-b border-[#173B67]/10 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#477C68]">
          {isBn ? "যোগাযোগ ও পোর্টাল" : "Contact & Digital Corner"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? "যোগাযোগ এবং অভিভাবক-শিক্ষার্থী কর্নার" : "Contact Office & Student / Parent Corner"}
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Verified Contact Information */}
        <div className="rounded-2xl bg-white border border-[#173B67]/10 p-7 space-y-5 shadow-sm">
          <h2 className="text-xl font-bold text-[#173B67]">
            {isBn ? "স্কুল অফিসের ঠিকানা ও নম্বর" : "Official School Contact"}
          </h2>

          <div className="space-y-4 text-sm">
            {(brand.address || brand.address_bn) && (
              <div className="flex items-start gap-3">
                <MapPin size={18} className="text-[#477C68] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#173B67]">{isBn ? "ঠিকানা" : "Campus Address"}</div>
                  <div className="text-[#173B67]/80">
                    {isBn && brand.address_bn ? brand.address_bn : brand.address}
                  </div>
                </div>
              </div>
            )}
            {mapLink && (
              <div className="flex items-start gap-3">
                <MapPin size={18} className="text-[#477C68] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#173B67]">{isBn ? "Google Maps-এ লোকেশন" : "Campus Directions"}</div>
                  <a
                    href={mapLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#477C68] font-semibold hover:underline"
                  >
                    {isBn ? "রুট দেখুন ও যাতায়াতের দিকনির্দেশনা নিন" : "Get directions in Google Maps"}
                  </a>
                </div>
              </div>
            )}
            {brand.primary_phone && (
              <div className="flex items-start gap-3">
                <Phone size={18} className="text-[#477C68] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#173B67]">{isBn ? "প্রাথমিক অফিস" : "Primary Office"}</div>
                  <a
                    href={`tel:${brand.primary_phone}`}
                    onClick={() => trackSchoolConversion("phone_click", { surface: "contact" }, analyticsEnabled)}
                    className="text-[#477C68] font-semibold hover:underline"
                  >
                    {brand.primary_phone}
                  </a>
                </div>
              </div>
            )}
            {brand.whatsapp_phone && (
              <div className="flex items-start gap-3">
                <MessageCircle size={18} className="text-[#477C68] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#173B67]">{isBn ? "আইটি সেল / হোয়াটসঅ্যাপ" : "IT Cell / WhatsApp"}</div>
                  {whatsappHref ? (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackSchoolConversion("whatsapp_click", { surface: "contact" }, analyticsEnabled)}
                      className="text-[#477C68] font-semibold hover:underline"
                    >
                      {brand.whatsapp_phone}
                    </a>
                  ) : (
                    <span>{brand.whatsapp_phone}</span>
                  )}
                </div>
              </div>
            )}
            {brand.backup_phone && (
              <div className="flex items-start gap-3">
                <Phone size={18} className="text-[#173B67]/60 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#173B67]">{isBn ? "বিকল্প যোগাযোগ" : "Backup Office Phone"}</div>
                  <a href={`tel:${brand.backup_phone}`} className="text-[#173B67]/80 hover:underline">
                    {brand.backup_phone}
                  </a>
                </div>
              </div>
            )}
            {brand.email && (
              <div className="flex items-start gap-3">
                <Mail size={18} className="text-[#477C68] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#173B67]">{isBn ? "ইমেইল" : "Email"}</div>
                  <a href={`mailto:${brand.email}`} className="text-[#477C68] hover:underline">
                    {brand.email}
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Authenticated Student & Parent Corner (Education OS) */}
        <div className="rounded-2xl bg-[#173B67] text-[#FAF9F5] p-7 space-y-5 border-t-4 border-[#D9A441]">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F3CF7A]">
            <ShieldCheck size={15} />
            <span>{isBn ? "নিরাপদ লগইন পোর্টাল" : "Authenticated Education OS Access"}</span>
          </div>
          <h2 className="text-xl font-bold text-white">
            {isBn ? "অভিভাবক ও শিক্ষার্থী কর্নার" : "Student & Parent Corner"}
          </h2>
          <p className="text-xs text-[#FAF9F5]/80 leading-relaxed">
            {isBn
              ? "শিক্ষার্থীর ব্যক্তিগত প্রোফাইল, হাজিরা, পরীক্ষার ফলাফল ও ফি-রসিদ সম্পূর্ণ নিরাপদ লগইনের মাধ্যমে সংরক্ষিত থাকে।"
              : "Student profiles, attendance records, exam results, and fee receipts are protected behind verified Education OS login and are never publicly exposed."}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <Link
              href="https://educationosbd.com/login?tab=guardian"
              className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 p-4 flex items-center justify-between transition-colors"
            >
              <div>
                <div className="font-bold text-sm text-white">{isBn ? "অভিভাবক লগইন" : "Parent Portal"}</div>
                <div className="text-[11px] text-[#FAF9F5]/70">{isBn ? "হাজিরা, ফলাফল ও ফি" : "Attendance, Results & Fees"}</div>
              </div>
              <UserCheck size={18} className="text-[#D9A441]" />
            </Link>
            <Link
              href="https://educationosbd.com/login?tab=student"
              className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 p-4 flex items-center justify-between transition-colors"
            >
              <div>
                <div className="font-bold text-sm text-white">{isBn ? "শিক্ষার্থী লগইন" : "Student Portal"}</div>
                <div className="text-[11px] text-[#FAF9F5]/70">{isBn ? "রুটিন ও স্টাডি রুম" : "Routines & Study Room"}</div>
              </div>
              <BookOpen size={18} className="text-[#D9A441]" />
            </Link>
          </div>

          <Link
            href="https://educationosbd.com/login?tab=staff"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#F3CF7A] hover:underline"
          >
            <GraduationCap size={14} />
            <span>{isBn ? "শিক্ষক ও স্কুল অ্যাডমিন লগইন" : "Staff & School Admin Login"}</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      </div>
    </div>
  );
}
