"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  FileText,
  Loader2,
  MapPin,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useLanguage } from "@/components/providers";
import { resolveApiUrl } from "@/lib/api-client";
import type { PublicVacancy } from "@/lib/recruitment-api";
import { formatPublicDate, type PublicSiteBootstrap } from "@/lib/website-api";
import { useSchoolSiteContext } from "@/components/school-site/SchoolSiteContext";

const EMPLOYMENT_LABELS: Record<string, { en: string; bn: string }> = {
  full_time: { en: "Full-Time", bn: "পূর্ণকালীন" },
  part_time: { en: "Part-Time", bn: "খণ্ডকালীন" },
  contract: { en: "Contract", bn: "চুক্তিভিত্তিক" },
  internship: { en: "Internship", bn: "ইন্টার্নশিপ" },
};

export function SchoolCareersListView({
  site,
  vacancies,
}: {
  site: PublicSiteBootstrap;
  vacancies: PublicVacancy[];
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { href } = useSchoolSiteContext(site.slug);
  const brand = site.brand_identity || {};
  const schoolName = (isBn && brand.school_name_bn) || brand.school_name || "School";

  const [selectedDept, setSelectedDept] = useState("ALL");

  const departments = useMemo(() => {
    const set = new Set<string>();
    vacancies.forEach((v) => {
      if (v.department) set.add(v.department);
    });
    return ["ALL", ...Array.from(set).sort()];
  }, [vacancies]);

  const filtered = useMemo(
    () =>
      selectedDept === "ALL"
        ? vacancies
        : vacancies.filter((v) => v.department === selectedDept),
    [vacancies, selectedDept]
  );

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:py-14 space-y-10">
      <section className="rounded-3xl bg-[#173B67] px-6 py-10 text-white sm:px-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#F3CF7A]">
              <Briefcase size={14} />
              {isBn ? "ক্যারিয়ার ও নিয়োগ" : "Careers & Recruitment"}
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              {isBn ? `${schoolName}-এ আপনার ক্যারিয়ার গড়ুন` : `Build Your Career at ${schoolName}`}
            </h1>
            <p className="text-sm leading-7 text-slate-200">
              {isBn
                ? "চলমান পদসমূহে অনলাইনে আবেদন করুন অথবা ভবিষ্যৎ নিয়োগের জন্য আপনার সিভি জমা দিন। প্রতিটি আবেদন সরাসরি স্কুল প্রশাসনের মাধ্যমে যাচাই করা হয়।"
                : "Explore published teaching and administrative roles or submit a general CV for upcoming opportunities. All applications are reviewed directly by school leadership."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href={href("/careers/submit-cv")}
              className="inline-flex items-center gap-2 rounded-xl bg-[#D9A441] px-5 py-3 text-sm font-bold text-[#0F2645] shadow-sm transition hover:bg-[#c99535]"
            >
              <Upload size={16} />
              {isBn ? "সাধারণ সিভি জমা দিন" : "Submit General CV"}
            </Link>
          </div>
        </div>
      </section>

      {departments.length > 2 && (
        <div className="flex flex-wrap items-center gap-2">
          {departments.map((dept) => (
            <button
              key={dept}
              type="button"
              onClick={() => setSelectedDept(dept)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                selectedDept === dept
                  ? "bg-[#173B67] text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:border-[#477C68] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              {dept === "ALL" ? (isBn ? "সকল বিভাগ" : "All Departments") : dept}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <section className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-sm dark:border-slate-700 dark:bg-[#152036]">
          <Briefcase className="mx-auto mb-3 text-[#477C68]" size={36} />
          <h2 className="text-xl font-bold text-[#173B67] dark:text-white">
            {isBn ? "বর্তমানে কোনো প্রকাশিত শূন্যপদ নেই" : "No published openings right now"}
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-300">
            {isBn
              ? "আপনি তবুও আমাদের সাধারণ সিভি পুলে আপনার সিভি জমা রাখতে পারেন।"
              : "You can still share your profile and CV with our talent pool for upcoming teaching and staff roles."}
          </p>
          <div className="mt-6">
            <Link
              href={href("/careers/submit-cv")}
              className="inline-flex items-center gap-2 rounded-xl bg-[#173B67] px-5 py-3 text-sm font-bold text-white"
            >
              {isBn ? "সিভি জমা দিন" : "Submit General CV"}
              <ArrowRight size={15} />
            </Link>
          </div>
        </section>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filtered.map((job) => {
            const emp = EMPLOYMENT_LABELS[job.employment_type] || {
              en: job.employment_type,
              bn: job.employment_type,
            };
            return (
              <article
                key={job.id}
                className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-[#477C68] dark:border-slate-700 dark:bg-[#152036]"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className="rounded-full bg-[#EEF4F9] px-3 py-1 text-[#173B67] dark:bg-slate-800 dark:text-blue-200">
                      {job.department}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                      {isBn ? emp.bn : emp.en}
                    </span>
                  </div>
                  <h2 className="text-xl font-extrabold text-[#173B67] dark:text-white">
                    {(isBn && job.title_bn) || job.title}
                  </h2>
                  <p className="line-clamp-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {job.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500 dark:text-slate-400">
                    {job.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={13} />
                        {job.location}
                      </span>
                    )}
                    {job.deadline && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar size={13} />
                        {isBn ? "শেষ তারিখ: " : "Deadline: "}
                        {formatPublicDate(job.deadline)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <Link
                    href={href(`/careers/${job.slug}`)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200"
                  >
                    {isBn ? "বিস্তারিত দেখুন" : "View Details"}
                  </Link>
                  <Link
                    href={href(`/careers/${job.slug}/apply`)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#477C68] px-4 py-2 text-xs font-bold text-white hover:bg-[#3a6857]"
                  >
                    {isBn ? "আবেদন করুন" : "Apply Now"}
                    <ArrowRight size={14} />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}

export function SchoolVacancyDetailView({
  site,
  vacancy,
}: {
  site: PublicSiteBootstrap;
  vacancy: PublicVacancy;
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { href } = useSchoolSiteContext(site.slug);
  const emp = EMPLOYMENT_LABELS[vacancy.employment_type] || {
    en: vacancy.employment_type,
    bn: vacancy.employment_type,
  };

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 space-y-6">
      <Link
        href={href("/careers")}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#173B67] hover:underline dark:text-blue-300"
      >
        <ArrowLeft size={14} />
        {isBn ? "সকল শূন্যপদে ফিরে যান" : "Back to all careers"}
      </Link>

      <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-700 dark:bg-[#152036] space-y-6">
        <div className="space-y-3 border-b border-slate-100 pb-6 dark:border-slate-800">
          <div className="flex flex-wrap gap-2 text-xs font-bold">
            <span className="rounded-full bg-[#EEF4F9] px-3 py-1 text-[#173B67]">
              {vacancy.department}
            </span>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-800">
              {isBn ? emp.bn : emp.en}
            </span>
            {vacancy.deadline && (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-900">
                {isBn ? "শেষ তারিখ: " : "Apply by: "}
                {formatPublicDate(vacancy.deadline)}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-extrabold text-[#173B67] sm:text-3xl dark:text-white">
            {(isBn && vacancy.title_bn) || vacancy.title}
          </h1>
          <div className="flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
            {vacancy.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={14} />
                {vacancy.location}
              </span>
            )}
            {vacancy.compensation_note && <span>{vacancy.compensation_note}</span>}
          </div>
        </div>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#173B67] dark:text-white">
            {isBn ? "পদের বিবরণ" : "Role Overview"}
          </h2>
          <p className="whitespace-pre-line text-sm leading-7 text-slate-700 dark:text-slate-300">
            {vacancy.description}
          </p>
        </section>

        {vacancy.responsibilities && (
          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#173B67] dark:text-white">
              {isBn ? "মূল দায়িত্বসমূহ" : "Key Responsibilities"}
            </h2>
            <p className="whitespace-pre-line text-sm leading-7 text-slate-700 dark:text-slate-300">
              {vacancy.responsibilities}
            </p>
          </section>
        )}

        {vacancy.required_qualifications && (
          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#173B67] dark:text-white">
              {isBn ? "আবশ্যক যোগ্যতা" : "Required Qualifications"}
            </h2>
            <p className="whitespace-pre-line text-sm leading-7 text-slate-700 dark:text-slate-300">
              {vacancy.required_qualifications}
            </p>
          </section>
        )}

        {vacancy.preferred_qualifications && (
          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#173B67] dark:text-white">
              {isBn ? "অগ্রাধিকারযোগ্য যোগ্যতা" : "Preferred Qualifications"}
            </h2>
            <p className="whitespace-pre-line text-sm leading-7 text-slate-700 dark:text-slate-300">
              {vacancy.preferred_qualifications}
            </p>
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isBn
              ? "আপনার সিভি ও তথ্য সম্পূর্ণ গোপনীয়ভাবে সংরক্ষণ করা হবে।"
              : "Your CV and application data are stored privately and reviewed only by authorized staff."}
          </p>
          <Link
            href={href(`/careers/${vacancy.slug}/apply`)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#477C68] px-6 py-3 text-sm font-bold text-white hover:bg-[#3a6857]"
          >
            {isBn ? "এই পদে আবেদন করুন" : "Apply for this Role"}
            <ArrowRight size={16} />
          </Link>
        </div>
      </article>
    </main>
  );
}

export function SchoolCareerApplyView({
  site,
  vacancy,
}: {
  site: PublicSiteBootstrap;
  vacancy?: PublicVacancy | null;
}) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const router = useRouter();
  const { href } = useSchoolSiteContext(site.slug);
  const brand = site.brand_identity || {};
  const schoolName = (isBn && brand.school_name_bn) || brand.school_name || "School";

  const [candidateName, setCandidateName] = useState("");
  const [candidateEmail, setCandidateEmail] = useState("");
  const [candidatePhone, setCandidatePhone] = useState("");
  const [desiredDepartment, setDesiredDepartment] = useState(vacancy?.department || "Academics");
  const [experienceYears, setExperienceYears] = useState("");
  const [highestQualification, setHighestQualification] = useState("");
  const [coverNote, setCoverNote] = useState("");
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [humanContactRequested, setHumanContactRequested] = useState(false);
  const [websiteHp, setWebsiteHp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const fieldClass =
    "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#477C68] focus:ring-2 focus:ring-[#477C68]/15 dark:border-slate-700 dark:bg-slate-900 dark:text-white";
  const labelClass = "mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (candidateName.trim().length < 2 || !candidateEmail.includes("@") || candidatePhone.trim().length < 8) {
      setError(
        isBn
          ? "নাম, সঠিক ইমেইল এবং মোবাইল নম্বর পূরণ করুন।"
          : "Please enter your full name, a valid email address, and phone number."
      );
      return;
    }
    if (!consentAccepted) {
      setError(
        isBn
          ? "তথ্য প্রক্রিয়াকরণ ও গোপনীয়তা নীতিতে সম্মতি প্রদান বাধ্যতামূলক।"
          : "You must accept the recruitment privacy & retention consent before submitting."
      );
      return;
    }
    if (cvFile && cvFile.size > 5 * 1024 * 1024) {
      setError(isBn ? "সিভি ফাইল সর্বোচ্চ ৫ মেগাবাইট হতে পারে।" : "CV file must be 5 MB or smaller.");
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `career-${Date.now()}`;

      const qs = new URLSearchParams({ slug: site.slug });
      const res = await fetch(resolveApiUrl(`/api/v1/public/careers/applications?${qs.toString()}`), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          job_slug: vacancy?.slug || null,
          application_type: vacancy ? "vacancy" : "general_cv",
          desired_department: desiredDepartment.trim() || null,
          candidate_name: candidateName.trim(),
          candidate_email: candidateEmail.trim(),
          candidate_phone: candidatePhone.trim(),
          structured_answers: {
            experience_years: experienceYears.trim(),
            highest_qualification: highestQualification.trim(),
          },
          cover_note: coverNote.trim() || null,
          consent_accepted: consentAccepted,
          consent_version: "2026-v1",
          human_contact_requested: humanContactRequested,
          website_hp: websiteHp,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg =
          typeof data?.detail === "string"
            ? data.detail
            : "Could not submit your application. Please review your details and try again.";
        throw new Error(msg);
      }

      const publicRef = String(data.public_reference || "");
      const uploadToken = String(data.upload_token || "");

      if (cvFile && publicRef && uploadToken) {
        const fd = new FormData();
        fd.append("file", cvFile);
        const upRes = await fetch(
          resolveApiUrl(
            `/api/v1/public/careers/applications/${encodeURIComponent(publicRef)}/documents?${qs.toString()}`
          ),
          {
            method: "POST",
            headers: { "X-Application-Upload-Token": uploadToken },
            body: fd,
          }
        );
        const upData = await upRes.json().catch(() => null);
        if (!upRes.ok) {
          throw new Error(
            typeof upData?.detail === "string"
              ? `Application received (${publicRef}), but CV upload failed: ${upData.detail}`
              : `Application received (${publicRef}), but CV upload could not be completed.`
          );
        }
      }

      router.push(href(`/careers/application-success?ref=${encodeURIComponent(publicRef)}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 space-y-6">
      <Link
        href={href(vacancy ? `/careers/${vacancy.slug}` : "/careers")}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#173B67] hover:underline dark:text-blue-300"
      >
        <ArrowLeft size={14} />
        {isBn ? "ফিরে যান" : "Back"}
      </Link>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-700 dark:bg-[#152036]">
        <div className="mb-6 space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[#477C68]">
            {vacancy
              ? isBn
                ? "শূন্যপদে আবেদন"
                : "Vacancy Application"
              : isBn
                ? "সাধারণ সিভি জমা"
                : "General CV Submission"}
          </p>
          <h1 className="text-2xl font-extrabold text-[#173B67] dark:text-white">
            {vacancy
              ? (isBn && vacancy.title_bn) || vacancy.title
              : isBn
                ? `${schoolName} ট্যালেন্ট পুলে সিভি জমা দিন`
                : `Submit Your CV to ${schoolName}`}
          </h1>
        </div>

        {error && (
          <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Anti-bot honeypot */}
          <input
            type="text"
            name="website_hp"
            value={websiteHp}
            onChange={(e) => setWebsiteHp(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="hidden"
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className={labelClass}>{isBn ? "পূর্ণ নাম *" : "Full Name *"}</span>
              <input className={fieldClass} required value={candidateName} onChange={(e) => setCandidateName(e.target.value)} />
            </label>
            <label>
              <span className={labelClass}>{isBn ? "ইমেইল ঠিকানা *" : "Email Address *"}</span>
              <input className={fieldClass} type="email" required value={candidateEmail} onChange={(e) => setCandidateEmail(e.target.value)} />
            </label>
            <label>
              <span className={labelClass}>{isBn ? "মোবাইল নম্বর *" : "Phone Number *"}</span>
              <input className={fieldClass} type="tel" required placeholder="01XXXXXXXXX" value={candidatePhone} onChange={(e) => setCandidatePhone(e.target.value)} />
            </label>
            {!vacancy && (
              <label className="sm:col-span-2">
                <span className={labelClass}>{isBn ? "আগ্রহের বিভাগ / পদ" : "Preferred Department / Job Family"}</span>
                <input className={fieldClass} value={desiredDepartment} onChange={(e) => setDesiredDepartment(e.target.value)} placeholder="e.g. Primary Teaching, English, Administration" />
              </label>
            )}
            <label>
              <span className={labelClass}>{isBn ? "সর্বোচ্চ শিক্ষাগত যোগ্যতা" : "Highest Qualification"}</span>
              <input className={fieldClass} value={highestQualification} onChange={(e) => setHighestQualification(e.target.value)} placeholder="e.g. M.A. in English / B.Ed" />
            </label>
            <label>
              <span className={labelClass}>{isBn ? "অভিজ্ঞতা (বছর)" : "Years of Experience"}</span>
              <input className={fieldClass} value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} placeholder="e.g. 3 years" />
            </label>
            <label className="sm:col-span-2">
              <span className={labelClass}>{isBn ? "সংক্ষিপ্ত পরিচিতি / কভার নোট" : "Brief Cover Note (Optional)"}</span>
              <textarea className={fieldClass} rows={4} value={coverNote} onChange={(e) => setCoverNote(e.target.value)} />
            </label>
            <label className="sm:col-span-2">
              <span className={labelClass}>
                {isBn ? "সিভি সংযুক্ত করুন (PDF / DOC / DOCX, সর্বোচ্চ ৫MB)" : "Upload CV / Resume (PDF, DOC, or DOCX, max 5 MB)"}
              </span>
              <input
                type="file"
                accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => setCvFile(e.target.files?.[0] || null)}
                className="block w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-[#173B67] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
            </label>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-600 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300 space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-[#173B67] dark:text-blue-200">
              <ShieldCheck size={15} />
              <span>{isBn ? "গোপনীয়তা ও ডেটা সংরক্ষণ নীতি" : "Privacy & Retention Notice"}</span>
            </div>
            <p>
              {isBn
                ? `আপনার আবেদন ও সিভি শুধুমাত্র ${schoolName}-এর নিয়োগ প্রক্রিয়ার জন্য ব্যক্তিগত স্টোরেজে সংরক্ষিত হবে এবং ১৮০ দিন পর পর্যালোচনা সাপেক্ষে অপসারণ করা হবে।`
                : `Your application and CV are stored in private institutional storage solely for recruitment at ${schoolName} and retained for up to 180 days unless you request earlier removal.`}
            </p>
            <label className="flex items-start gap-2.5 pt-1 text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#477C68]"
              />
              <span>
                {isBn
                  ? "আমি উপরের গোপনীয়তা নীতিতে সম্মত এবং নিয়োগ প্রক্রিয়ার জন্য আমার তথ্য যাচাইয়ের অনুমতি দিচ্ছি। *"
                  : "I consent to the recruitment privacy notice and authorize school staff to review my application and contact me. *"}
              </span>
            </label>
            <label className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={humanContactRequested}
                onChange={(e) => setHumanContactRequested(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#477C68]"
              />
              <span>
                {isBn
                  ? "আমি সরাসরি মানব প্রতিনিধির মাধ্যমে যোগাযোগ পছন্দ করি।"
                  : "I prefer direct human staff follow-up for questions about this application."}
              </span>
            </label>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#477C68] px-6 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-[#3a6857] disabled:opacity-60 sm:w-auto"
            >
              {submitting ? <Loader2 className="animate-spin" size={16} /> : <FileText size={16} />}
              {isBn ? "আবেদন জমা দিন" : "Submit Application"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}

export function SchoolCareerSuccessView({ site }: { site: PublicSiteBootstrap }) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const searchParams = useSearchParams();
  const { href } = useSchoolSiteContext(site.slug);
  const ref = searchParams.get("ref") || "";

  const [confirmation, setConfirmation] = useState<{
    public_reference: string;
    status: string;
    documents_attached: number;
    submitted_at?: string | null;
  } | null>(null);

  useEffect(() => {
    if (!ref) return;
    const qs = new URLSearchParams({ slug: site.slug });
    fetch(
      resolveApiUrl(`/api/v1/public/careers/applications/status/${encodeURIComponent(ref)}?${qs.toString()}`),
      { method: "GET", cache: "no-store" }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.public_reference) setConfirmation(d);
      })
      .catch(() => {});
  }, [ref, site.slug]);

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-14 sm:px-6">
      <section className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm dark:border-emerald-900/50 dark:bg-[#152036]">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
          <CheckCircle2 size={30} />
        </div>
        <h1 className="text-2xl font-extrabold text-[#173B67] dark:text-white">
          {isBn ? "আপনার আবেদন সফলভাবে জমা হয়েছে" : "Application Received"}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          {isBn
            ? "গোপনীয়তার স্বার্থে এই পৃষ্ঠায় আপনার ব্যক্তিগত তথ্য প্রদর্শন করা হচ্ছে না। অনুগ্রহ করে নিচের রেফারেন্স নম্বরটি সংরক্ষণ করুন।"
            : "For your privacy, personal details are not shown on this confirmation screen. Please keep your reference code below."}
        </p>

        {ref && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isBn ? "আবেদন রেফারেন্স" : "Application Reference"}
            </p>
            <p className="mt-1 font-mono text-xl font-extrabold text-[#173B67] dark:text-[#F3CF7A]">
              {confirmation?.public_reference || ref}
            </p>
            {confirmation && (
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                Status: <span className="font-semibold uppercase">{confirmation.status}</span> · CVs attached:{" "}
                <span className="font-semibold">{confirmation.documents_attached}</span>
              </p>
            )}
          </div>
        )}

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href={href("/careers")}
            className="rounded-xl bg-[#173B67] px-5 py-2.5 text-sm font-bold text-white"
          >
            {isBn ? "অন্যান্য শূন্যপদ দেখুন" : "View Open Roles"}
          </Link>
          <Link
            href={href("/")}
            className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-700 dark:border-slate-600 dark:text-slate-200"
          >
            {isBn ? "হোমপেজে ফিরুন" : "Return Home"}
          </Link>
        </div>
      </section>
    </main>
  );
}
