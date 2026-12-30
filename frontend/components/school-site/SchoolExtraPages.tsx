"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  CreditCard,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Quote,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { useLanguage } from "@/components/providers";
import {
  buildWhatsAppHref,
  trackSchoolConversion,
  type PublicAcademicsData,
  type PublicCoreExam,
  type PublicExamSchedule,
  type PublicFeeStructure,
  type PublicLeadershipMember,
  type PublicMarksDistribution,
  type PublicSchoolEvent,
  type PublicSiteBootstrap,
} from "@/lib/website-api";
import { RevealOnScroll, StaggerCard } from "@/components/school-site/MotionPrimitives";
import { useSchoolSiteContext } from "@/components/school-site/SchoolSiteContext";

function isApprovedCopy(text?: string | null): boolean {
  const s = (text || "").trim();
  if (!s) return false;
  if (s.startsWith("[Pending") || s.startsWith("[প্রশাসনিক অনুমোদনের অপেক্ষায়]")) return false;
  return true;
}

/* ============================================================================
 * 1. MISSION & VISION VIEW
 * ========================================================================== */
export function SchoolMissionVisionView({ site }: { site: PublicSiteBootstrap }) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { href } = useSchoolSiteContext(site.slug);
  const brand = site.brand_identity || {};
  const about = site.about_sections || {};
  const schoolName = (isBn && brand.school_name_bn) || brand.school_name || "";

  const mission = (isBn ? about.mission_bn || about.mission_en : about.mission_en) || "";
  const vision = (isBn ? about.vision_bn || about.vision_en : about.vision_en) || "";
  const philosophy = (isBn ? about.philosophy_bn || about.philosophy_en : about.philosophy_en) || "";
  const history = (isBn ? about.history_bn || about.history_en : about.history_en) || "";
  const values: any[] = Array.isArray(about.core_values) ? about.core_values : [];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="space-y-3 border-b border-[#173B67]/10 pb-8">
        <p className="text-xs font-bold uppercase tracking-widest text-[#477C68]">
          {isBn ? "লক্ষ্য, রূপকল্প ও মূল্যবোধ" : "Institutional Charter"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? `${schoolName} — লক্ষ্য ও রূপকল্প` : `Mission & Vision — ${schoolName}`}
        </h1>
        <p className="text-sm sm:text-base text-[#173B67]/80 max-w-3xl leading-relaxed">
          {isBn ? about.overview_bn || about.overview_en : about.overview_en}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <RevealOnScroll className="rounded-2xl bg-white border border-[#173B67]/10 p-7 space-y-3 shadow-sm">
          <div className="w-10 h-10 rounded-xl bg-[#173B67] text-[#D9A441] flex items-center justify-center">
            <Compass size={20} />
          </div>
          <h2 className="text-xl font-bold text-[#173B67]">
            {isBn ? "আমাদের লক্ষ্য (Mission)" : "Our Mission"}
          </h2>
          <p className="text-sm text-[#173B67]/80 leading-relaxed">
            {isApprovedCopy(mission)
              ? mission
              : isBn
              ? "প্রতিষ্ঠানের আনুষ্ঠানিক মিশন বিবৃতি প্রশাসনিক অনুমোদনের পর এখানে প্রকাশিত হবে।"
              : "Our formal institutional mission statement is maintained in Education OS and displayed here upon administrative approval."}
          </p>
        </RevealOnScroll>

        <RevealOnScroll delayMs={80} className="rounded-2xl bg-[#EEF4F9] text-[#263445] border border-[#E5E9EF] border-t-4 border-t-[#D9A441] p-7 space-y-3 shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-[#173B67] text-[#D9A441] flex items-center justify-center">
            <Eye size={20} />
          </div>
          <h2 className="text-xl font-bold text-[#173B67]">
            {isBn ? "আমাদের রূপকল্প (Vision)" : "Our Vision"}
          </h2>
          <p className="text-sm text-[#263445]/90 leading-relaxed">
            {isApprovedCopy(vision)
              ? vision
              : isBn
              ? "প্রতিষ্ঠানের আনুষ্ঠানিক ভিশন বিবৃতি প্রশাসনিক অনুমোদনের পর এখানে প্রকাশিত হবে।"
              : "Our formal institutional vision statement is maintained in Education OS and displayed here upon administrative approval."}
          </p>
        </RevealOnScroll>
      </div>

      {(isApprovedCopy(philosophy) || isApprovedCopy(history)) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {isApprovedCopy(philosophy) && (
            <div className="rounded-2xl bg-white border border-[#173B67]/10 p-6 space-y-2">
              <h3 className="font-bold text-lg text-[#173B67]">
                {isBn ? "শিক্ষা দর্শন" : "Educational Philosophy"}
              </h3>
              <p className="text-sm text-[#173B67]/80 leading-relaxed">{philosophy}</p>
            </div>
          )}
          {isApprovedCopy(history) && (
            <div className="rounded-2xl bg-white border border-[#173B67]/10 p-6 space-y-2">
              <h3 className="font-bold text-lg text-[#173B67]">
                {isBn ? "প্রাতিষ্ঠানিক ইতিহাস" : "Institutional Heritage"}
              </h3>
              <p className="text-sm text-[#173B67]/80 leading-relaxed">{history}</p>
            </div>
          )}
        </div>
      )}

      {values.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-2xl font-bold text-[#173B67]">{isBn ? "মূল্যবোধ" : "Core Values"}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {values.map((v, idx) => (
              <StaggerCard key={idx} index={idx}>
                <div className="rounded-2xl bg-white border border-[#173B67]/10 border-t-4 border-t-[#D9A441] p-6 shadow-sm">
                  <div className="text-xs font-mono text-[#477C68] font-bold mb-1">0{idx + 1}</div>
                  <div className="font-bold text-base text-[#173B67]">
                    {isBn ? v.title_bn || v.title_en : v.title_en}
                  </div>
                </div>
              </StaggerCard>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        <Link href={href("/principal-message")} className="px-5 py-2.5 rounded-xl bg-[#173B67] text-white text-xs font-bold inline-flex items-center gap-1.5">
          <span>{isBn ? "অধ্যক্ষের বার্তা" : "Principal's Message"}</span>
          <ArrowRight size={13} />
        </Link>
        <Link href={href("/administration")} className="px-5 py-2.5 rounded-xl border border-[#173B67]/20 text-[#173B67] text-xs font-bold inline-flex items-center gap-1.5">
          <span>{isBn ? "প্রশাসন ও নেতৃত্ব" : "School Administration"}</span>
        </Link>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. PRINCIPAL'S MESSAGE VIEW
 * ========================================================================== */
export function SchoolPrincipalMessageView({
  site,
  members,
}: {
  site: PublicSiteBootstrap;
  members: PublicLeadershipMember[];
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { href, mediaUrl } = useSchoolSiteContext(site.slug);
  const brand = site.brand_identity || {};
  const home = site.home_sections || {};
  const schoolName = (isBn && brand.school_name_bn) || brand.school_name || "";

  const principal =
    members.find((m) => m.is_featured_principal || m.category === "PRINCIPAL") ||
    site.featured_principal ||
    null;
  const fallback = home.principal_welcome || {};

  const name =
    (isBn ? principal?.full_name_bn || principal?.full_name : principal?.full_name) ||
    (isBn ? fallback.name_bn || fallback.name : fallback.name) ||
    "";
  const role =
    (isBn ? principal?.role_title_bn || principal?.role_title : principal?.role_title) ||
    (isBn ? fallback.designation_bn || fallback.designation_en : fallback.designation_en) ||
    (isBn ? "অধ্যক্ষ" : "Principal");
  const message =
    (isBn ? principal?.message_bn || principal?.message : principal?.message) ||
    (isBn ? fallback.message_bn || fallback.message_en : fallback.message_en) ||
    "";
  const photo = mediaUrl(principal?.photo_url || fallback.photo_url);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-2 border-b border-[#173B67]/10 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#477C68]">
          {isBn ? "নেতৃত্বের বার্তা" : "Office of the Principal"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? "অধ্যক্ষের বার্তা" : "Principal's Message"}
        </h1>
      </div>

      <RevealOnScroll className="rounded-3xl bg-white border border-[#E5E9EF] shadow-xs overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="md:col-span-4 bg-[#EEF4F9] text-[#263445] p-8 flex flex-col items-center justify-center text-center space-y-4 border-b md:border-b-0 md:border-r border-[#E5E9EF]">
          <div className="w-32 h-32 rounded-full border-2 border-[#D9A441] bg-[#173B67] overflow-hidden flex items-center justify-center shadow-sm">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt={name || role} className="w-full h-full object-cover" />
            ) : (
              <UserCheck size={42} className="text-[#D9A441]" />
            )}
          </div>
          <div className="space-y-1">
            {name && <h2 className="font-bold text-lg text-[#173B67]">{name}</h2>}
            <p className="text-xs font-semibold text-[#477C68]">{role}</p>
            {principal?.qualification && (
              <p className="text-[11px] text-[#64748B]">{principal.qualification}</p>
            )}
            <p className="text-[11px] text-[#64748B] pt-1">{schoolName}</p>
          </div>
        </div>

        <div className="md:col-span-8 p-8 sm:p-10 space-y-5">
          <Quote size={28} className="text-[#D9A441]" />
          <div className="text-sm sm:text-base text-[#173B67]/85 leading-relaxed whitespace-pre-line">
            {message ||
              (isBn
                ? "অধ্যক্ষের শুভেচ্ছা ও দিকনির্দেশনামূলক বার্তা প্রশাসনিক অনুমোদনের পর এখানে প্রকাশিত হবে।"
                : "The Principal's official message will appear here once published from the Education OS Website Manager.")}
          </div>
          <div className="pt-4 border-t border-[#173B67]/10 flex flex-wrap gap-3">
            <Link href={href("/administration")} className="text-xs font-bold text-[#285C91] hover:underline inline-flex items-center gap-1">
              <span>{isBn ? "প্রশাসন ও পরিচালনা পর্ষদ দেখুন" : "View School Administration"}</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </RevealOnScroll>
    </div>
  );
}

/* ============================================================================
 * 3. ADMINISTRATION & LEADERSHIP DIRECTORY VIEW
 * ========================================================================== */
export function SchoolAdministrationView({
  site,
  members,
}: {
  site: PublicSiteBootstrap;
  members: PublicLeadershipMember[];
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { mediaUrl } = useSchoolSiteContext(site.slug);
  const about = site.about_sections || {};
  const legacyLeadership: any[] = Array.isArray(about.leadership) ? about.leadership : [];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-2 border-b border-[#173B67]/10 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#477C68]">
          {isBn ? "পরিচালনা ও প্রশাসন" : "Governance & Leadership"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? "প্রতিষ্ঠান প্রশাসন ও পরিচালনা পর্ষদ" : "School Administration & Leadership"}
        </h1>
      </div>

      {members.length === 0 && legacyLeadership.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#173B67]/10 p-10 text-center space-y-2">
          <Users size={30} className="mx-auto text-[#173B67]/35" />
          <p className="font-semibold text-[#173B67]">
            {isBn
              ? "প্রশাসন ও পরিচালনা পর্ষদের অনুমোদিত তথ্য হালনাগাদ করা হচ্ছে।"
              : "Leadership and administration directory profiles are maintained in Education OS."}
          </p>
          <p className="text-xs text-[#173B67]/65">
            {isBn
              ? "কেবলমাত্র স্কুল প্রশাসন কর্তৃক অনুমোদিত প্রোফাইল এখানে প্রকাশিত হয়।"
              : "Only verified leadership and administrative officials approved by the school appear here."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {members.map((m, idx) => {
            const photo = mediaUrl(m.photo_url);
            return (
              <StaggerCard key={m.id} index={idx}>
                <div className="h-full rounded-2xl bg-white border border-[#173B67]/10 p-6 space-y-4 shadow-sm">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-full bg-[#173B67] text-[#F3CF7A] flex items-center justify-center font-bold overflow-hidden shrink-0 border border-[#D9A441]/50">
                      {photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photo} alt={m.full_name} className="w-full h-full object-cover" />
                      ) : (
                        m.full_name.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-[#285C91]">
                        {m.category.replace(/_/g, " ")}
                      </span>
                      <h2 className="font-bold text-base text-[#173B67] truncate">
                        {isBn && m.full_name_bn ? m.full_name_bn : m.full_name}
                      </h2>
                      <div className="text-xs font-semibold text-[#477C68]">
                        {isBn && m.role_title_bn ? m.role_title_bn : m.role_title}
                      </div>
                    </div>
                  </div>
                  {m.qualification && (
                    <div className="text-xs text-[#173B67]/65 font-medium">{m.qualification}</div>
                  )}
                  {(m.message || m.message_bn) && (
                    <p className="text-xs text-[#173B67]/80 leading-relaxed line-clamp-4">
                      {isBn ? m.message_bn || m.message : m.message}
                    </p>
                  )}
                  {m.email_public && (
                    <div className="text-xs text-[#285C91] flex items-center gap-1.5 pt-1">
                      <Mail size={12} />
                      <span>{m.email_public}</span>
                    </div>
                  )}
                </div>
              </StaggerCard>
            );
          })}

          {legacyLeadership.map((l, idx) => (
            <div key={`legacy-${idx}`} className="rounded-2xl bg-white border border-[#173B67]/10 p-6 space-y-2 shadow-sm">
              <div className="font-bold text-base text-[#173B67]">{l.name}</div>
              <div className="text-xs font-semibold text-[#477C68]">{l.role}</div>
              {l.message && <p className="text-xs text-[#173B67]/80 leading-relaxed">{l.message}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 4. PROGRAMS & CURRICULUM VIEW
 * ========================================================================== */
export function SchoolProgramsView({
  site,
  academicsData,
  degraded = false,
}: {
  site: PublicSiteBootstrap;
  academicsData: PublicAcademicsData | null;
  degraded?: boolean;
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { href } = useSchoolSiteContext(site.slug);
  const home = site.home_sections || {};
  const sec = academicsData?.academics_sections || site.academics_sections || {};
  const classPrograms: any[] = Array.isArray(sec.class_programs) ? sec.class_programs : [];
  const specialPrograms: any[] = Array.isArray(home.special_programs) ? home.special_programs : [];
  const gradeLevels = Array.isArray(academicsData?.grade_levels) ? academicsData.grade_levels : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="space-y-3 border-b border-[#173B67]/10 pb-8">
        <p className="text-xs font-bold uppercase tracking-widest text-[#477C68]">
          {isBn ? "শিক্ষা কার্যক্রম" : "Academic Programs"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? "শ্রেণিভিত্তিক প্রোগ্রাম ও বিশেষায়িত পাঠ্যক্রম" : "Class-Wise & Special Academic Programs"}
        </h1>
        <p className="text-sm sm:text-base text-[#173B67]/80 max-w-3xl leading-relaxed">
          {isBn ? sec.overview_bn || sec.overview_en : sec.overview_en}
        </p>
        {degraded && (
          <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 rounded-xl px-4 py-2.5 max-w-2xl">
            {isBn
              ? "লাইভ পাঠ্যবিষয় তালিকা সাময়িকভাবে লোড করা যায়নি। প্রকাশিত শ্রেণিভিত্তিক প্রোগ্রাম তথ্য নিচে প্রদর্শিত হচ্ছে।"
              : "Live subject-level sync is temporarily unavailable. Published class program information is shown below."}
          </p>
        )}
      </div>

      <section className="space-y-5">
        <h2 className="text-2xl font-bold text-[#173B67]">
          {isBn ? "শ্রেণিসমূহ" : "Core Grade Programs"}
        </h2>
        {classPrograms.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E9EF] bg-[#FAF9F5] p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-[#173B67]">
              {isBn
                ? "শ্রেণিভিত্তিক একাডেমিক প্রোগ্রাম তথ্য এখনো প্রকাশিত হয়নি।"
                : "Class-wise academic program details have not been published yet."}
            </p>
            <p className="text-xs text-[#64748B]">
              {isBn
                ? "বিস্তারিত তথ্যের জন্য স্কুল অফিসে যোগাযোগ করুন অথবা ভর্তি পাতা দেখুন।"
                : "Please contact the school office or visit our admissions page for current session details."}
            </p>
          </div>
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {classPrograms.map((p, idx) => (
            <StaggerCard key={idx} index={idx}>
              <div className="h-full rounded-2xl bg-white border border-[#173B67]/10 p-5 space-y-2 shadow-sm">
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
            </StaggerCard>
          ))}
        </div>
        )}
      </section>

      {specialPrograms.length > 0 && (
        <section className="space-y-5">
          <h2 className="text-2xl font-bold text-[#173B67]">
            {isBn ? "বিশেষ একাডেমিক ও সহশিক্ষা প্রোগ্রাম" : "Special Enrichment Programs"}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {specialPrograms.map((sp, idx) => (
              <div key={idx} className="rounded-2xl bg-[#FAF9F5] border border-[#E5E9EF] border-t-4 border-t-[#D9A441] p-6 space-y-3">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#285C91]">
                  <Sparkles size={11} className="text-[#D9A441]" />
                  {isBn ? sp.tag_bn || sp.tag_en : sp.tag_en}
                </span>
                <h3 className="font-bold text-lg text-[#173B67]">
                  {isBn ? sp.title_bn || sp.title_en : sp.title_en}
                </h3>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  {isBn ? sp.summary_bn || sp.summary_en : sp.summary_en}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {gradeLevels.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-2xl font-bold text-[#173B67]">
            {isBn ? "পাঠ্যবিষয় তালিকা" : "Subjects Synced from Education OS"}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {gradeLevels.map((g) => (
              <div key={g.id} className="rounded-2xl bg-white border border-[#173B67]/10 p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base text-[#173B67]">{g.name}</h3>
                  {g.academic_year && <span className="text-xs font-mono text-[#173B67]/60">{g.academic_year}</span>}
                </div>
                {g.subjects.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {g.subjects.map((s) => (
                      <span key={s.id} className="px-2.5 py-1 rounded-md bg-[#FAF9F5] border border-[#173B67]/10 text-xs font-medium">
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

      <div className="flex flex-wrap gap-3">
        <Link href={href("/class-routine")} className="px-5 py-2.5 rounded-xl bg-[#173B67] text-white text-xs font-bold">
          {isBn ? "ক্লাস রুটিন দেখুন" : "View Class Routine"}
        </Link>
        <Link href={href("/marks-distribution")} className="px-5 py-2.5 rounded-xl border border-[#173B67]/20 text-xs font-bold">
          {isBn ? "নম্বর বণ্টন দেখুন" : "View Marks Distribution"}
        </Link>
      </div>
    </div>
  );
}

/* ============================================================================
 * 5. FEE STRUCTURE VIEW
 * ========================================================================== */
export function SchoolFeeStructureView({
  site,
  fees,
}: {
  site: PublicSiteBootstrap;
  fees: PublicFeeStructure[];
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { href } = useSchoolSiteContext(site.slug);
  const brand = site.brand_identity || {};
  const adm = site.admission_sections || {};

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-3 border-b border-[#173B67]/10 pb-8">
        <p className="text-xs font-bold uppercase tracking-widest text-[#477C68]">
          {isBn ? "বেতন ও ফি কাঠামো" : "Tuition & Admission Fees"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? "শ্রেণিভিত্তিক ফি কাঠামো" : "Institutional Fee Structure"}
        </h1>
        {(adm.discount_waiver_notice_en || adm.discount_waiver_notice_bn) && (
          <div className="rounded-xl bg-[#477C68]/10 border border-[#477C68]/25 p-4 text-xs sm:text-sm font-medium text-[#173B67] max-w-3xl">
            {isBn && adm.discount_waiver_notice_bn
              ? adm.discount_waiver_notice_bn
              : adm.discount_waiver_notice_en}
          </div>
        )}
      </div>

      {fees.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#173B67]/10 p-8 space-y-4">
          <div className="flex items-center gap-2 font-bold text-[#173B67]">
            <CreditCard size={18} className="text-[#D9A441]" />
            <span>{isBn ? "প্রশাসনিক ফি নির্দেশিকা" : "Fee Schedule Disclosure"}</span>
          </div>
          <p className="text-sm text-[#173B67]/80 leading-relaxed">
            {isBn && adm.fee_disclosure_note_bn
              ? adm.fee_disclosure_note_bn
              : adm.fee_disclosure_note_en ||
                "Official class-wise fee schedules are maintained by school administration and will appear here once published."}
          </p>
          {brand.primary_phone && (
            <p className="text-xs font-semibold text-[#477C68]">
              {isBn ? "অফিস হেল্পলাইন:" : "Admissions Office:"} {brand.primary_phone}
            </p>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#173B67]/10 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#173B67] text-[#FAF9F5] text-xs uppercase">
              <tr>
                <th className="px-4 py-3.5">{isBn ? "শ্রেণি" : "Class"}</th>
                <th className="px-4 py-3.5">{isBn ? "শিক্ষাবর্ষ" : "Session"}</th>
                <th className="px-4 py-3.5">{isBn ? "ভর্তি ফি (৳)" : "Admission Fee (BDT)"}</th>
                <th className="px-4 py-3.5">{isBn ? "মাসিক বেতন (৳)" : "Monthly Tuition (BDT)"}</th>
                <th className="px-4 py-3.5">{isBn ? "সেশন ফি (৳)" : "Session Fee (BDT)"}</th>
                <th className="px-4 py-3.5">{isBn ? "ছাড় / মন্তব্য" : "Waiver / Notes"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#173B67]/10">
              {fees.map((f) => (
                <tr key={f.id} className="hover:bg-[#FAF9F5]/70">
                  <td className="px-4 py-3.5 font-bold text-[#173B67]">
                    {isBn && f.class_name_bn ? f.class_name_bn : f.class_name}
                  </td>
                  <td className="px-4 py-3.5 text-xs font-mono">{f.academic_year}</td>
                  <td className="px-4 py-3.5 font-semibold">৳{f.admission_fee.toLocaleString("en-US")}</td>
                  <td className="px-4 py-3.5 font-semibold text-[#2B5446]">৳{f.tuition_fee_monthly.toLocaleString("en-US")}</td>
                  <td className="px-4 py-3.5">
                    {f.session_fee !== null && f.session_fee !== undefined
                      ? `৳${f.session_fee.toLocaleString("en-US")}`
                      : "—"}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-[#173B67]/75">
                    {(isBn ? f.waiver_summary_bn || f.waiver_summary : f.waiver_summary) ||
                      (isBn ? f.notes_bn || f.notes : f.notes) ||
                      "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <Link
          href={href("/admissions")}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#477C68] hover:bg-[#3B6857] text-white text-xs font-bold"
        >
          <span>{isBn ? "ভর্তি অনুসন্ধান জমা দিন" : "Submit Admission Inquiry"}</span>
          <ArrowRight size={14} />
        </Link>
      </div>
    </div>
  );
}

/* ============================================================================
 * 6. CLASS ROUTINE VIEW
 * ========================================================================== */
export function SchoolClassRoutineView({
  site,
  academicsData,
}: {
  site: PublicSiteBootstrap;
  academicsData: PublicAcademicsData | null;
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const routines = academicsData?.routines || [];

  const [selectedClass, setSelectedClass] = useState("ALL");
  const [selectedDay, setSelectedDay] = useState("ALL");

  const classes = useMemo(() => Array.from(new Set(routines.map((r) => r.class_name))), [routines]);
  const days = useMemo(() => Array.from(new Set(routines.map((r) => r.day_of_week))), [routines]);

  const filtered = useMemo(
    () =>
      routines.filter(
        (r) =>
          (selectedClass === "ALL" || r.class_name === selectedClass) &&
          (selectedDay === "ALL" || r.day_of_week === selectedDay)
      ),
    [routines, selectedClass, selectedDay]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2 border-b border-[#173B67]/10 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#477C68]">
          {isBn ? "দৈনিক পাঠদান সময়সূচি" : "Academic Timetable"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? "ক্লাস রুটিন" : "Class Routine"}
        </h1>
      </div>

      {(classes.length > 0 || days.length > 0) && (
        <div className="flex flex-wrap items-center gap-3">
          {classes.length > 0 && (
            <select
              aria-label="Filter by class"
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="rounded-xl border border-[#173B67]/15 bg-white px-3.5 py-2 text-xs font-semibold"
            >
              <option value="ALL">{isBn ? "সকল শ্রেণি" : "All Classes"}</option>
              {classes.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
          {days.length > 0 && (
            <select
              aria-label="Filter by day"
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              className="rounded-xl border border-[#173B67]/15 bg-white px-3.5 py-2 text-xs font-semibold"
            >
              <option value="ALL">{isBn ? "সকল বার" : "All Days"}</option>
              {days.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#173B67]/10 p-8 text-sm text-[#173B67]/70">
          {isBn
            ? "এডুকেশন ওএস থেকে ক্লাস রুটিন প্রকাশিত হলে স্বয়ংক্রিয়ভাবে এখানে প্রদর্শিত হবে।"
            : "Published class routines from Education OS appear here automatically."}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#173B67]/10 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#173B67] text-[#FAF9F5] text-xs uppercase">
              <tr>
                <th className="px-4 py-3">{isBn ? "শ্রেণি" : "Class"}</th>
                <th className="px-4 py-3">{isBn ? "শাখা / শিফট" : "Section / Shift"}</th>
                <th className="px-4 py-3">{isBn ? "বার" : "Day"}</th>
                <th className="px-4 py-3">{isBn ? "পিরিয়ড" : "Period"}</th>
                <th className="px-4 py-3">{isBn ? "সময়" : "Time"}</th>
                <th className="px-4 py-3">{isBn ? "বিষয়" : "Subject"}</th>
                <th className="px-4 py-3">{isBn ? "কক্ষ" : "Room"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#173B67]/10">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-[#FAF9F5]/70">
                  <td className="px-4 py-3 font-bold">{r.class_name}</td>
                  <td className="px-4 py-3 text-xs">{r.section || "A"} • {r.shift || "Morning"}</td>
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
    </div>
  );
}

/* ============================================================================
 * 7. EXAMINATION SCHEDULE VIEW
 * ========================================================================== */
export function SchoolExamScheduleView({
  site,
  schedules,
  coreExams,
}: {
  site: PublicSiteBootstrap;
  schedules: PublicExamSchedule[];
  coreExams: PublicCoreExam[];
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const [selectedClass, setSelectedClass] = useState("ALL");

  const classes = useMemo(
    () => Array.from(new Set(schedules.map((s) => s.class_name))),
    [schedules]
  );
  const filtered =
    selectedClass === "ALL" ? schedules : schedules.filter((s) => s.class_name === selectedClass);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-2 border-b border-[#173B67]/10 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#285C91]">
          {isBn ? "পরীক্ষা ও মূল্যায়ন" : "Assessments & Examinations"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? "পরীক্ষার সময়সূচি" : "Examination Schedule"}
        </h1>
      </div>

      {classes.length > 0 && (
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
          {classes.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setSelectedClass(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                selectedClass === c ? "bg-[#173B67] text-white" : "bg-white border border-[#173B67]/15"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 && coreExams.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#173B67]/10 p-8 text-sm text-[#173B67]/70 flex items-center gap-3">
          <ClipboardList size={20} className="text-[#173B67]/40 shrink-0" />
          <span>
            {isBn
              ? "পরীক্ষার সময়সূচি প্রশাসনিক অনুমোদনের পর এখানে প্রকাশিত হবে।"
              : "Upcoming examination timetables published from the Website CMS appear here automatically."}
          </span>
        </div>
      ) : (
        <div className="space-y-8">
          {filtered.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-[#173B67]/10 bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#173B67] text-[#FAF9F5] text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">{isBn ? "পরীক্ষা" : "Examination"}</th>
                    <th className="px-4 py-3">{isBn ? "শ্রেণি" : "Class"}</th>
                    <th className="px-4 py-3">{isBn ? "বিষয়" : "Subject"}</th>
                    <th className="px-4 py-3">{isBn ? "তারিখ" : "Date"}</th>
                    <th className="px-4 py-3">{isBn ? "সময়" : "Time"}</th>
                    <th className="px-4 py-3">{isBn ? "কক্ষ" : "Room"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#173B67]/10">
                  {filtered.map((s) => (
                    <tr key={s.id} className="hover:bg-[#FAF9F5]/70">
                      <td className="px-4 py-3 font-bold">
                        {isBn && s.exam_name_bn ? s.exam_name_bn : s.exam_name}
                        {s.term && <span className="block text-[11px] font-normal text-[#173B67]/60">{s.term}</span>}
                      </td>
                      <td className="px-4 py-3 font-semibold">{s.class_name}</td>
                      <td className="px-4 py-3 text-[#477C68] font-semibold">
                        {isBn && s.subject_name_bn ? s.subject_name_bn : s.subject_name}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{s.exam_date || "—"}</td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {s.start_time ? `${s.start_time}${s.end_time ? ` – ${s.end_time}` : ""}` : "—"}
                      </td>
                      <td className="px-4 py-3 text-xs">{s.room_number || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {coreExams.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-[#173B67]">
                {isBn ? "টার্ম পরীক্ষা সারসংক্ষেপ" : "Scheduled Term Assessments"}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {coreExams.map((ex) => (
                  <div key={ex.id} className="rounded-2xl bg-white border border-[#173B67]/10 p-5 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#477C68]/10 text-[#477C68]">
                      {ex.status}
                    </span>
                    <div className="font-bold text-base text-[#173B67]">{ex.name}</div>
                    <div className="text-xs text-[#173B67]/70">
                      {ex.class_name || "All Classes"} • {ex.subject}
                    </div>
                    {ex.start_date && (
                      <div className="text-xs font-mono text-[#173B67]/60">
                        {ex.start_date} {ex.end_date ? `→ ${ex.end_date}` : ""}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 8. MARKS DISTRIBUTION VIEW
 * ========================================================================== */
export function SchoolMarksDistributionView({
  distributions,
}: {
  distributions: PublicMarksDistribution[];
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const [selectedClass, setSelectedClass] = useState("ALL");

  const classes = useMemo(
    () => Array.from(new Set(distributions.map((d) => d.class_name))),
    [distributions]
  );
  const filtered =
    selectedClass === "ALL"
      ? distributions
      : distributions.filter((d) => d.class_name === selectedClass);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2 border-b border-[#173B67]/10 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#477C68]">
          {isBn ? "মূল্যায়ন কাঠামো" : "Assessment Blueprint"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? "বিষয়ভিত্তিক নম্বর বণ্টন" : "Marks Distribution"}
        </h1>
      </div>

      {classes.length > 0 && (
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
          {classes.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setSelectedClass(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                selectedClass === c ? "bg-[#173B67] text-white" : "bg-white border border-[#173B67]/15"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#173B67]/10 p-8 text-sm text-[#173B67]/70 flex items-center gap-3">
          <FileSpreadsheet size={20} className="text-[#173B67]/40 shrink-0" />
          <span>
            {isBn
              ? "শ্রেণি ও বিষয়ভিত্তিক নম্বর বণ্টন ওয়েবসাইট ম্যানেজার থেকে প্রকাশিত হলে এখানে দেখা যাবে।"
              : "Subject-wise marks distributions published in Website Management appear here."}
          </span>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#173B67]/10 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#173B67] text-[#FAF9F5] text-xs uppercase">
              <tr>
                <th className="px-4 py-3">{isBn ? "শ্রেণি" : "Class"}</th>
                <th className="px-4 py-3">{isBn ? "বিষয়" : "Subject"}</th>
                <th className="px-4 py-3">{isBn ? "লিখিত" : "Written"}</th>
                <th className="px-4 py-3">{isBn ? "মৌখিক / MCQ" : "Oral / MCQ"}</th>
                <th className="px-4 py-3">{isBn ? "ব্যবহারিক / CA" : "Practical / CA"}</th>
                <th className="px-4 py-3">{isBn ? "মোট নম্বর" : "Total"}</th>
                <th className="px-4 py-3">{isBn ? "পাস নম্বর" : "Pass Marks"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#173B67]/10">
              {filtered.map((d) => (
                <tr key={d.id} className="hover:bg-[#FAF9F5]/70">
                  <td className="px-4 py-3 font-bold">{d.class_name}</td>
                  <td className="px-4 py-3 font-semibold text-[#477C68]">
                    {isBn && d.subject_name_bn ? d.subject_name_bn : d.subject_name}
                  </td>
                  <td className="px-4 py-3 font-mono">{d.written_marks}</td>
                  <td className="px-4 py-3 font-mono">{d.mcq_or_oral_marks}</td>
                  <td className="px-4 py-3 font-mono">{d.practical_or_ca_marks}</td>
                  <td className="px-4 py-3 font-mono font-bold text-[#173B67]">{d.total_marks}</td>
                  <td className="px-4 py-3 font-mono text-[#B83A3A] font-semibold">{d.pass_marks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 9. EVENTS VIEW
 * ========================================================================== */
const EVENT_CATEGORIES = [
  { id: "ALL", en: "All Events", bn: "সকল অনুষ্ঠান" },
  { id: "ACADEMIC", en: "Academic", bn: "একাডেমিক" },
  { id: "ADMISSION", en: "Admission", bn: "ভর্তি" },
  { id: "CULTURAL", en: "Cultural", bn: "সাংস্কৃতিক" },
  { id: "SPORTS", en: "Sports", bn: "ক্রীড়া" },
  { id: "CELEBRATION", en: "Celebration", bn: "উদযাপন" },
  { id: "HOLIDAY", en: "Holiday", bn: "ছুটি" },
];

export function SchoolEventsView({
  site,
  events,
}: {
  site: PublicSiteBootstrap;
  events: PublicSchoolEvent[];
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { mediaUrl } = useSchoolSiteContext(site.slug);
  const [cat, setCat] = useState("ALL");

  const filtered = cat === "ALL" ? events : events.filter((e) => e.category === cat);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2 border-b border-[#173B67]/10 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#D9A441]">
          {isBn ? "ক্যাম্পাস ক্যালেন্ডার" : "Institutional Calendar"}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#173B67]">
          {isBn ? "বিদ্যালয়ের অনুষ্ঠান ও কার্যক্রম" : "School Events & Milestones"}
        </h1>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {EVENT_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCat(c.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              cat === c.id ? "bg-[#173B67] text-white" : "bg-white border border-[#173B67]/15"
            }`}
          >
            {isBn ? c.bn : c.en}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#173B67]/10 p-10 text-center space-y-2">
          <Award size={28} className="mx-auto text-[#173B67]/35" />
          <p className="text-sm font-semibold text-[#173B67]">
            {isBn ? "এই বিভাগে কোনো প্রকাশিত অনুষ্ঠান নেই।" : "No public events scheduled in this category."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((ev, idx) => {
            const cover = mediaUrl(ev.cover_image_url);
            return (
              <StaggerCard key={ev.id} index={idx}>
                <article className="h-full rounded-2xl bg-white border border-[#173B67]/10 overflow-hidden shadow-sm flex flex-col">
                  {cover && (
                    <div className="h-44 overflow-hidden bg-[#173B67]/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={cover} alt={ev.title} loading="lazy" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="p-6 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#477C68]/10 text-[#477C68]">
                          {ev.category}
                        </span>
                        {ev.event_date && (
                          <span className="font-mono text-[#173B67]/60">{ev.event_date}</span>
                        )}
                      </div>
                      <h2 className="font-bold text-lg text-[#173B67]">
                        {isBn && ev.title_bn ? ev.title_bn : ev.title}
                      </h2>
                      {(ev.description || ev.description_bn) && (
                        <p className="text-xs text-[#173B67]/75 leading-relaxed">
                          {isBn ? ev.description_bn || ev.description : ev.description}
                        </p>
                      )}
                    </div>
                    <div className="pt-3 border-t border-[#173B67]/10 space-y-1 text-xs text-[#173B67]/65">
                      {ev.time_label && (
                        <div className="flex items-center gap-1.5">
                          <Clock size={12} className="text-[#D9A441]" />
                          <span>{ev.time_label}</span>
                        </div>
                      )}
                      {(ev.venue || ev.venue_bn) && (
                        <div className="flex items-center gap-1.5">
                          <MapPin size={12} className="text-[#477C68]" />
                          <span>{isBn && ev.venue_bn ? ev.venue_bn : ev.venue}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              </StaggerCard>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 10. PARENT PORTAL VIEW
 * ========================================================================== */
export function SchoolParentPortalView({ site }: { site: PublicSiteBootstrap }) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { href } = useSchoolSiteContext(site.slug);
  const brand = site.brand_identity || {};
  const schoolName = (isBn && brand.school_name_bn) || brand.school_name || "";
  const analyticsEnabled = Boolean(brand.analytics_enabled);
  const whatsappHref = buildWhatsAppHref(brand.whatsapp_phone || brand.primary_phone);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="rounded-3xl bg-[#173B67] text-[#FAF9F5] p-8 sm:p-12 border-b-4 border-[#D9A441] space-y-4">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#F3CF7A]">
          <ShieldCheck size={15} />
          <span>{isBn ? "নিরাপদ অভিভাবক ও শিক্ষার্থী পোর্টাল" : "Authenticated Education OS Portal"}</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white">
          {isBn ? `${schoolName} — অভিভাবক পোর্টাল` : `${schoolName} — Parent & Student Portal`}
        </h1>
        <p className="text-sm sm:text-base text-[#FAF9F5]/80 max-w-3xl leading-relaxed">
          {isBn
            ? "শিক্ষার্থীর দৈনিক হাজিরা, পরীক্ষার মার্কশিট, ক্লাস রুটিন, বেতন রসিদ এবং অফিশিয়াল বিজ্ঞপ্তি দেখতে আপনার নিরাপদ এডুকেশন ওএস অ্যাকাউন্টে লগইন করুন।"
            : "Student attendance records, progress cards, fee receipts, and class schedules are strictly protected behind verified Education OS authentication."}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          {
            tab: "guardian",
            icon: Users,
            titleEn: "Parent / Guardian Portal",
            titleBn: "অভিভাবক পোর্টাল",
            descEn: "Track child attendance, view progress reports, download fee receipts, and message teachers.",
            descBn: "সন্তানের হাজিরা, ফলাফল, ফি রসিদ ও শিক্ষকদের সাথে সরাসরি যোগাযোগ করুন।",
            ctaEn: "Parent Sign In",
            ctaBn: "অভিভাবক লগইন",
          },
          {
            tab: "student",
            icon: BookOpen,
            titleEn: "Student Study Room",
            titleBn: "শিক্ষার্থী পোর্টাল",
            descEn: "Check daily class routines, exam schedules, notices, and AI-assisted study tools.",
            descBn: "ক্লাস রুটিন, পরীক্ষার সময়সূচি, নোটিশ ও স্টাডি রুম ব্যবহার করুন।",
            ctaEn: "Student Sign In",
            ctaBn: "শিক্ষার্থী লগইন",
          },
          {
            tab: "staff",
            icon: GraduationCap,
            titleEn: "Faculty & Admin Portal",
            titleBn: "শিক্ষক ও প্রশাসন পোর্টাল",
            descEn: "Manage attendance, marks entry, notices, admissions, and website content.",
            descBn: "হাজিরা, নম্বর এন্ট্রি, নোটিশ, ভর্তি ও ওয়েবসাইট ব্যবস্থাপনা পরিচালনা করুন।",
            ctaEn: "Staff Sign In",
            ctaBn: "স্টাফ লগইন",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.tab}
              href={`https://educationosbd.com/login?tab=${card.tab}`}
              onClick={() =>
                trackSchoolConversion("portal_login_click", { surface: `parent_portal_${card.tab}` }, analyticsEnabled)
              }
              className="group rounded-2xl bg-white border border-[#173B67]/10 hover:border-[#285C91] p-7 space-y-4 shadow-sm hover:shadow-md transition-all"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#173B67] text-[#D9A441] flex items-center justify-center">
                <Icon size={22} />
              </div>
              <h2 className="font-bold text-lg text-[#173B67]">
                {isBn ? card.titleBn : card.titleEn}
              </h2>
              <p className="text-xs text-[#173B67]/75 leading-relaxed">
                {isBn ? card.descBn : card.descEn}
              </p>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#285C91] group-hover:gap-2.5 transition-all">
                <span>{isBn ? card.ctaBn : card.ctaEn}</span>
                <ArrowRight size={13} />
              </span>
            </Link>
          );
        })}
      </div>

      <div className="rounded-2xl bg-white border border-[#173B67]/10 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <KeyRound size={20} className="text-[#477C68] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="font-bold text-sm text-[#173B67]">
              {isBn ? "নতুন অ্যাকাউন্ট সক্রিয়করণ বা ভর্তি ট্র্যাকিং" : "Account Activation & Admission Tracking"}
            </h3>
            <p className="text-xs text-[#173B67]/70">
              {isBn
                ? "স্কুল থেকে আমন্ত্রণ কোড পেলে অ্যাকাউন্ট সক্রিয় করুন অথবা ভর্তি অনুসন্ধানের অবস্থা দেখুন।"
                : "Activate an invited guardian/staff account or check your submitted admission inquiry status."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <Link href="/activate" className="px-4 py-2 rounded-xl bg-[#173B67] text-white text-xs font-bold">
            {isBn ? "অ্যাকাউন্ট সক্রিয় করুন" : "Activate Account"}
          </Link>
          <Link href={href("/admissions#track")} className="px-4 py-2 rounded-xl border border-[#173B67]/20 text-xs font-bold">
            {isBn ? "আবেদন ট্র্যাক করুন" : "Track Admission"}
          </Link>
          {whatsappHref && (
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-xl bg-[#477C68] text-white text-xs font-bold inline-flex items-center gap-1.5">
              <Phone size={13} />
              <span>{isBn ? "সহায়তা" : "Support"}</span>
            </a>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs text-[#173B67]/65">
        <CheckCircle2 size={14} className="text-[#477C68]" />
        <span>
          {isBn
            ? "প্রতিষ্ঠানের সকল গোপনীয় তথ্য রোল-ভিত্তিক অনুমোদন এবং এনক্রিপ্টেড সেশনের মাধ্যমে সুরক্ষিত।"
            : "All student, guardian, and fee records are isolated by tenant-scoped RBAC and PostgreSQL Row-Level Security."}
        </span>
      </div>
    </div>
  );
}
