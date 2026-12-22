"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, ClipboardCheck, Loader2, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/components/providers";
import { resolveApiUrl } from "@/lib/api-client";
import { buildWhatsAppHref, trackSchoolConversion } from "@/lib/website-api";
import type { PublicSiteBootstrap } from "@/lib/website-api";
import { useSchoolSiteContext } from "@/components/school-site/SchoolSiteContext";

type AdmissionSessionOption = {
  id: string;
  session_name: string;
  academic_year: string;
  classes: string[];
};

type ApplicationForm = {
  session_id: string;
  class_name: string;
  student_name: string;
  date_of_birth: string;
  gender: "Male" | "Female" | "Other";
  father_name: string;
  mother_name: string;
  guardian_name: string;
  guardian_relationship: string;
  guardian_phone: string;
  guardian_email: string;
  present_address: string;
  permanent_address: string;
  previous_school: string;
  declaration_accepted: boolean;
  consent_to_contact: boolean;
  website_hp: string;
};

const emptyForm: ApplicationForm = {
  session_id: "",
  class_name: "",
  student_name: "",
  date_of_birth: "",
  gender: "Male",
  father_name: "",
  mother_name: "",
  guardian_name: "",
  guardian_relationship: "Father",
  guardian_phone: "",
  guardian_email: "",
  present_address: "",
  permanent_address: "",
  previous_school: "",
  declaration_accepted: false,
  consent_to_contact: false,
  website_hp: "",
};

function validBdPhone(value: string): boolean {
  return /^(?:\+?88)?01[3-9]\d{8}$/.test(value.replace(/[\s().-]/g, ""));
}

export default function SchoolAdmissionsApplication({ site }: { site: PublicSiteBootstrap }) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const router = useRouter();
  const { href } = useSchoolSiteContext(site.slug);
  const brand = site.brand_identity || {};
  const schoolName = (isBn && brand.school_name_bn) || brand.school_name || "School";
  const helpPhone = brand.primary_phone || brand.backup_phone || "";
  const helpWhatsapp = buildWhatsAppHref(brand.whatsapp_phone || brand.primary_phone);
  const [sessions, setSessions] = useState<AdmissionSessionOption[]>([]);
  const [applicationEnabled, setApplicationEnabled] = useState(false);
  const [form, setForm] = useState<ApplicationForm>(emptyForm);
  const [step, setStep] = useState(0);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const [retryOptions, setRetryOptions] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ application_number: string; status: string; class_name: string; academic_year: string; message: string } | null>(null);

  const selectedSession = sessions.find((item) => item.id === form.session_id);
  const classes = selectedSession?.classes || [];
  const labels = isBn
    ? ["শিক্ষার্থী ও শ্রেণি", "অভিভাবকের তথ্য", "ঠিকানা ও পূর্ববর্তী শিক্ষা", "যাচাই ও জমা"]
    : ["Student & Class", "Guardian Details", "Address & Education", "Review & Submit"];

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    async function loadOptions() {
      setLoadingOptions(true);
      setOptionsError("");
      try {
        const response = await fetch(resolveApiUrl("/api/v1/public/site/admissions/options"), {
          method: "GET",
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.detail || `Admission options could not be loaded (HTTP ${response.status}).`);
        if (cancelled) return;
        const available = Array.isArray(data?.sessions) ? data.sessions as AdmissionSessionOption[] : [];
        setSessions(available);
        setApplicationEnabled(Boolean(data?.application_enabled));
        if (available.length) {
          setForm((current) => ({
            ...current,
            session_id: available[0].id,
            class_name: available[0].classes[0] || "",
          }));
        }
      } catch (err) {
        if (!cancelled) {
          setOptionsError(
            err instanceof Error && err.name === "AbortError"
              ? "The admission service is taking longer than expected. Please retry or contact the school."
              : err instanceof Error
                ? err.message
                : "Unable to load admission sessions."
          );
        }
      } finally {
        window.clearTimeout(timeout);
        if (!cancelled) setLoadingOptions(false);
      }
    }
    void loadOptions();
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [retryOptions]);

  const update = <K extends keyof ApplicationForm>(key: K, value: ApplicationForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const fieldClass = "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:border-[#477C68] focus:ring-2 focus:ring-[#477C68]/15";
  const labelClass = "mb-1.5 block text-sm font-semibold text-slate-700";

  function validateStep(): boolean {
    setError("");
    if (step === 0) {
      if (!form.session_id || !form.class_name || form.student_name.trim().length < 2 || !form.date_of_birth) {
        setError(isBn ? "শিক্ষার্থীর তথ্য, সেশন, শ্রেণি ও জন্মতারিখ পূরণ করুন।" : "Complete the session, class, student name and date of birth.");
        return false;
      }
      if (new Date(form.date_of_birth) > new Date()) {
        setError(isBn ? "জন্মতারিখ ভবিষ্যতের হতে পারে না।" : "Date of birth cannot be in the future.");
        return false;
      }
    }
    if (step === 1) {
      if (form.guardian_name.trim().length < 2 || form.guardian_relationship.trim().length < 2 || !validBdPhone(form.guardian_phone)) {
        setError(isBn ? "অভিভাবকের নাম, সম্পর্ক ও সঠিক বাংলাদেশি মোবাইল নম্বর দিন।" : "Enter the guardian name, relationship and a valid Bangladesh mobile number.");
        return false;
      }
      if (form.guardian_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.guardian_email)) {
        setError(isBn ? "সঠিক ইমেইল ঠিকানা দিন।" : "Enter a valid email address.");
        return false;
      }
    }
    if (step === 2 && form.present_address.trim().length < 5) {
      setError(isBn ? "বর্তমান ঠিকানা লিখুন।" : "Enter the present address.");
      return false;
    }
    return true;
  }

  function nextStep() {
    if (validateStep()) setStep((current) => Math.min(current + 1, 3));
  }

  async function submitApplication() {
    setError("");
    if (!form.declaration_accepted || !form.consent_to_contact) {
      setError(isBn ? "ঘোষণা ও যোগাযোগের সম্মতি গ্রহণ করতে হবে।" : "Accept the guardian declaration and contact consent before submitting.");
      return;
    }
    if (!validBdPhone(form.guardian_phone)) {
      setError(isBn ? "সঠিক বাংলাদেশি মোবাইল নম্বর দিন।" : "Enter a valid Bangladesh mobile number.");
      setStep(1);
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(resolveApiUrl("/api/v1/public/site/admissions/apply"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = typeof data?.detail === "string" ? data.detail : "Application could not be submitted. Please try again.";
        throw new Error(detail);
      }
      setResult(data);
      trackSchoolConversion("admission_application_submitted", {
        class_name: data.class_name,
        academic_year: data.academic_year,
        source: "public_admission_form",
      }, Boolean(brand.analytics_enabled));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Application submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
        <section className="rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-sm sm:p-10">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"><CheckCircle2 size={34} /></div>
          <p className="text-sm font-bold uppercase tracking-wider text-emerald-700">{isBn ? "আবেদন সফলভাবে জমা হয়েছে" : "Application submitted successfully"}</p>
          <h1 className="mt-2 text-2xl font-extrabold text-[#173B67]">{isBn ? "ধন্যবাদ! আপনার আবেদন গ্রহণ করা হয়েছে।" : "Thank you. Your application has been received."}</h1>
          <div className="my-6 rounded-2xl bg-slate-50 p-5">
            <p className="text-xs font-semibold text-slate-500">{isBn ? "আপনার আবেদন রেফারেন্স নম্বর" : "Your application reference"}</p>
            <p className="mt-2 break-all font-mono text-2xl font-extrabold tracking-wide text-[#173B67]">{result.application_number}</p>
            <p className="mt-2 text-sm text-slate-600">{result.class_name} · {result.academic_year}</p>
          </div>
          <p className="text-sm leading-7 text-slate-600">{isBn ? "স্কুল কর্তৃপক্ষ আপনার সঙ্গে যোগাযোগ করে প্রয়োজনীয় কাগজপত্র ও ফি যাচাই করবে। যাচাই ও অনুমোদনের আগে ভর্তি চূড়ান্ত নয়।" : result.message}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a href={`https://wa.me/8801705587837?text=${encodeURIComponent(isBn ? `আমার আবেদন নম্বর ${result.application_number}। আবেদন বিষয়ে জানতে চাই।` : `My admission application reference is ${result.application_number}. I would like an update.`)}`} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-[#477C68] px-5 py-3 text-sm font-bold text-white">{isBn ? "WhatsApp-এ যোগাযোগ" : "Contact on WhatsApp"}</a>
            <button type="button" onClick={() => router.push("/admissions")} className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700">{isBn ? "ভর্তি তথ্য" : "Admissions information"}</button>
          </div>
        </section>
      </main>
    );
  }

  if (loadingOptions) {
    return <div className="mx-auto flex min-h-[50vh] max-w-3xl items-center justify-center gap-3 px-4 text-sm text-slate-600"><Loader2 className="animate-spin" />{isBn ? "ভর্তি সেশনের তথ্য লোড হচ্ছে..." : "Loading available admission sessions..."}</div>;
  }

  if (!applicationEnabled || sessions.length === 0) {
    const title = optionsError
      ? (isBn ? "ভর্তি ফর্ম লোড করা যাচ্ছে না" : "We couldn't load the admission form")
      : !applicationEnabled
        ? (isBn ? "অনলাইন ভর্তি আবেদন সাময়িকভাবে বন্ধ" : "Online applications are temporarily paused")
        : (isBn ? "এখনো কোনো উন্মুক্ত ভর্তি সেশন নেই" : "No admission session is currently open");
    const description = optionsError
      ? (isBn ? "আপনার আবেদন হারিয়ে যায়নি—ফর্মটি এখনো জমা হয়নি। আবার চেষ্টা করুন অথবা স্কুল অফিসের সহায়তা নিন।" : "Your application has not been submitted. Retry the form or contact the admissions office for assistance.")
      : !applicationEnabled
        ? (isBn ? "স্কুল কর্তৃপক্ষ অনলাইন আবেদন পুনরায় চালু করলে এই ফর্মে আবেদন করা যাবে। আপাতত ভর্তি অনুসন্ধান জমা দিতে পারেন।" : "The school has temporarily paused online applications. You can still send an admission inquiry.")
        : (isBn ? "এই মুহূর্তে অনলাইন আবেদনের জন্য কোনো সেশন খোলা নেই। ভর্তি অনুসন্ধান জমা দিন—স্কুল অফিস আপনার সঙ্গে যোগাযোগ করবে।" : "The school has not opened an online admission session yet. Send an inquiry and the admissions office will contact you.");
    return (
      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <section className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-9">
          <ClipboardCheck className="mx-auto mb-4 text-[#477C68]" size={38} />
          <h1 className="text-2xl font-bold text-[#173B67]">{title}</h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-slate-600">{description}</p>
          {optionsError ? <p role="alert" className="mx-auto mt-3 max-w-xl rounded-xl bg-amber-50 px-4 py-3 text-left text-xs leading-6 text-amber-900">{optionsError}</p> : null}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {optionsError ? (
              <button type="button" onClick={() => setRetryOptions((value) => value + 1)} className="rounded-xl bg-[#173B67] px-5 py-3 text-sm font-bold text-white">
                {isBn ? "আবার চেষ্টা করুন" : "Retry"}
              </button>
            ) : null}
            <a href="/admissions" className="rounded-xl bg-[#477C68] px-5 py-3 text-sm font-bold text-white">{isBn ? "ভর্তি অনুসন্ধান জমা দিন" : "Send an admission inquiry"}</a>
            <a href="tel:01971122084" className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700">01971122084</a>
            <a href="https://wa.me/8801705587837" target="_blank" rel="noopener noreferrer" className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700">WhatsApp</a>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#477C68]">{isBn ? "অনলাইন ভর্তি আবেদন" : "Online Admission Application"}</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#173B67] sm:text-4xl">{isBn ? "শিক্ষার্থীর ভর্তি আবেদন" : "Student Admission Application"}</h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">{isBn ? `${schoolName}-এ ভর্তির জন্য অভিভাবক এই ফর্মটি পূরণ করবেন। আবেদন জমা দেওয়ার পর স্কুল কর্তৃপক্ষ যোগাযোগ করে কাগজপত্র ও ফি যাচাই করবে।` : `Complete this application for ${schoolName}. The school will contact the guardian to verify documents and fees before confirming admission.`}</p>
      </div>

      <div className="mb-7 grid grid-cols-4 gap-2">
        {labels.map((label, index) => (
          <div key={label} className="min-w-0">
            <div className={`h-1.5 rounded-full ${index <= step ? "bg-[#477C68]" : "bg-slate-200"}`} />
            <p className={`mt-2 truncate text-[10px] font-semibold sm:text-xs ${index === step ? "text-[#173B67]" : "text-slate-400"}`}>{index + 1}. {label}</p>
          </div>
        ))}
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        {error && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

        {step === 0 && (
          <div className="space-y-5">
            <h2 className="text-xl font-bold text-[#173B67]">{isBn ? "শিক্ষার্থীর তথ্য" : "Student information"}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className={labelClass}>{isBn ? "ভর্তি সেশন *" : "Admission session *"}</span><select className={fieldClass} value={form.session_id} onChange={(e) => { const s = sessions.find((item) => item.id === e.target.value); setForm((v) => ({ ...v, session_id: e.target.value, class_name: s?.classes[0] || "" })); }}>{sessions.map((s) => <option key={s.id} value={s.id}>{s.session_name} ({s.academic_year})</option>)}</select></label>
              <label><span className={labelClass}>{isBn ? "ভর্তি ইচ্ছুক শ্রেণি *" : "Applying for class *"}</span><select className={fieldClass} value={form.class_name} onChange={(e) => update("class_name", e.target.value)}>{classes.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
              <label className="sm:col-span-2"><span className={labelClass}>{isBn ? "শিক্ষার্থীর পূর্ণ নাম *" : "Student's full name *"}</span><input className={fieldClass} value={form.student_name} onChange={(e) => update("student_name", e.target.value)} autoComplete="name" maxLength={200} /></label>
              <label><span className={labelClass}>{isBn ? "জন্মতারিখ *" : "Date of birth *"}</span><input className={fieldClass} type="date" value={form.date_of_birth} onChange={(e) => update("date_of_birth", e.target.value)} /></label>
              <label><span className={labelClass}>{isBn ? "লিঙ্গ *" : "Gender *"}</span><select className={fieldClass} value={form.gender} onChange={(e) => update("gender", e.target.value as ApplicationForm["gender"])}><option value="Male">{isBn ? "ছেলে" : "Male"}</option><option value="Female">{isBn ? "মেয়ে" : "Female"}</option><option value="Other">{isBn ? "অন্যান্য" : "Other"}</option></select></label>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <h2 className="text-xl font-bold text-[#173B67]">{isBn ? "অভিভাবকের যোগাযোগের তথ্য" : "Parent / guardian details"}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className={labelClass}>{isBn ? "অভিভাবকের পূর্ণ নাম *" : "Guardian's full name *"}</span><input className={fieldClass} value={form.guardian_name} onChange={(e) => update("guardian_name", e.target.value)} autoComplete="name" /></label>
              <label><span className={labelClass}>{isBn ? "শিক্ষার্থীর সঙ্গে সম্পর্ক *" : "Relationship to student *"}</span><select className={fieldClass} value={form.guardian_relationship} onChange={(e) => update("guardian_relationship", e.target.value)}><option>Father</option><option>Mother</option><option>Legal Guardian</option><option>Other</option></select></label>
              <label><span className={labelClass}>{isBn ? "মোবাইল নম্বর *" : "Mobile number *"}</span><input className={fieldClass} type="tel" inputMode="tel" placeholder="01XXXXXXXXX" value={form.guardian_phone} onChange={(e) => update("guardian_phone", e.target.value)} autoComplete="tel" /></label>
              <label><span className={labelClass}>{isBn ? "ইমেইল (ঐচ্ছিক)" : "Email (optional)"}</span><input className={fieldClass} type="email" value={form.guardian_email} onChange={(e) => update("guardian_email", e.target.value)} autoComplete="email" /></label>
              <label><span className={labelClass}>{isBn ? "পিতার নাম (ঐচ্ছিক)" : "Father's name (optional)"}</span><input className={fieldClass} value={form.father_name} onChange={(e) => update("father_name", e.target.value)} /></label>
              <label><span className={labelClass}>{isBn ? "মাতার নাম (ঐচ্ছিক)" : "Mother's name (optional)"}</span><input className={fieldClass} value={form.mother_name} onChange={(e) => update("mother_name", e.target.value)} /></label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <h2 className="text-xl font-bold text-[#173B67]">{isBn ? "ঠিকানা ও পূর্ববর্তী শিক্ষা" : "Address & previous education"}</h2>
            <div className="grid gap-4">
              <label><span className={labelClass}>{isBn ? "বর্তমান ঠিকানা *" : "Present address *"}</span><textarea className={fieldClass} rows={3} value={form.present_address} onChange={(e) => update("present_address", e.target.value)} autoComplete="street-address" /></label>
              <label><span className={labelClass}>{isBn ? "স্থায়ী ঠিকানা (ঐচ্ছিক)" : "Permanent address (optional)"}</span><textarea className={fieldClass} rows={2} value={form.permanent_address} onChange={(e) => update("permanent_address", e.target.value)} /></label>
              <label><span className={labelClass}>{isBn ? "পূর্ববর্তী স্কুল (ঐচ্ছিক)" : "Previous school (optional)"}</span><input className={fieldClass} value={form.previous_school} onChange={(e) => update("previous_school", e.target.value)} /></label>
            </div>
            <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm leading-6 text-blue-900"><ShieldCheck className="mb-2" size={19} />{isBn ? "প্রাথমিক অনলাইন আবেদনে NID বা শিশুর কাগজপত্র আপলোড বাধ্যতামূলক করা হয়নি। স্কুল কর্তৃপক্ষ পরবর্তী যাচাইয়ের সময় প্রয়োজনীয় নথি ও ফি সম্পর্কে জানাবে।" : "NID and child-document uploads are not required at this initial online stage. The school will request and verify the necessary documents and fees during follow-up."}</div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <h2 className="text-xl font-bold text-[#173B67]">{isBn ? "আবেদন যাচাই করুন" : "Review your application"}</h2>
            <div className="grid gap-3 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
              {[[isBn ? "সেশন" : "Session", selectedSession?.session_name], [isBn ? "শ্রেণি" : "Class", form.class_name], [isBn ? "শিক্ষার্থী" : "Student", form.student_name], [isBn ? "জন্মতারিখ" : "Date of birth", form.date_of_birth], [isBn ? "অভিভাবক" : "Guardian", form.guardian_name], [isBn ? "সম্পর্ক" : "Relationship", form.guardian_relationship], [isBn ? "মোবাইল" : "Mobile", form.guardian_phone], [isBn ? "ঠিকানা" : "Address", form.present_address], [isBn ? "পূর্ববর্তী স্কুল" : "Previous school", form.previous_school || "—"]].map(([label, value]) => <div key={label}><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-1 break-words font-semibold text-slate-800">{value}</p></div>)}
            </div>
            <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4 text-sm leading-6 text-slate-700"><input className="mt-1 h-4 w-4 shrink-0 accent-[#477C68]" type="checkbox" checked={form.declaration_accepted} onChange={(e) => update("declaration_accepted", e.target.checked)} /><span>{isBn ? "আমি ঘোষণা করছি যে প্রদত্ত তথ্য আমার জানা মতে সঠিক এবং আমি শিক্ষার্থীর অভিভাবক/আইনগত দায়িত্বপ্রাপ্ত ব্যক্তি। *" : "I confirm that the information provided is accurate to the best of my knowledge and that I am the student's parent or legal guardian. *"}</span></label>
            <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4 text-sm leading-6 text-slate-700"><input className="mt-1 h-4 w-4 shrink-0 accent-[#477C68]" type="checkbox" checked={form.consent_to_contact} onChange={(e) => update("consent_to_contact", e.target.checked)} /><span>{isBn ? `ভর্তি আবেদন যাচাই ও পরবর্তী ধাপ জানাতে ${schoolName} আমাকে ফোন বা WhatsApp-এ যোগাযোগ করতে পারবে। *` : `${schoolName} may contact me by phone or WhatsApp to review this application and explain the next steps. *`}</span></label>
            <p className="text-xs leading-5 text-slate-500">{isBn ? "আপনার আবেদন জমা হলেই ভর্তি নিশ্চিত হয় না। স্কুল কর্তৃপক্ষের যোগাযোগ, নথি ও ফি যাচাই এবং অনুমোদনের পর চূড়ান্ত ভর্তি সম্পন্ন হবে।" : "Submitting this application does not confirm admission. Final admission follows school contact, document and fee verification, and approval."}</p>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          <button type="button" onClick={() => step === 0 ? router.push(href("/admissions")) : setStep((v) => v - 1)} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700"><ArrowLeft size={16} />{isBn ? "পেছনে" : "Back"}</button>
          {step < 3 ? <button type="button" onClick={nextStep} className="inline-flex items-center gap-2 rounded-xl bg-[#173B67] px-6 py-3 text-sm font-bold text-white">{isBn ? "পরবর্তী ধাপ" : "Continue"}<ArrowRight size={16} /></button> : <button type="button" disabled={submitting} onClick={submitApplication} className="inline-flex items-center gap-2 rounded-xl bg-[#477C68] px-6 py-3 text-sm font-bold text-white disabled:opacity-60">{submitting ? <Loader2 className="animate-spin" size={16} /> : <CheckCircle2 size={16} />}{isBn ? "আবেদন জমা দিন" : "Submit application"}</button>}
        </div>
      </section>
      {(helpPhone || helpWhatsapp) && (
        <p className="mt-5 text-center text-xs text-slate-500">
          {isBn ? "সহায়তা প্রয়োজন? " : "Need help? "}
          {helpPhone && <a className="font-bold text-[#477C68] underline" href={`tel:${helpPhone}`}>{helpPhone}</a>}
          {helpPhone && helpWhatsapp ? " · " : ""}
          {helpWhatsapp && <a className="font-bold text-[#477C68] underline" href={helpWhatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
        </p>
      )}
    </main>
  );
}
