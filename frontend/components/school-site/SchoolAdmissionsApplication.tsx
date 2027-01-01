"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, ClipboardCheck, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/components/providers";
import { resolveApiUrl } from "@/lib/api-client";
import {
  fetchPublicAdmissionOptions,
  fetchPublicAdmissionQuote,
} from "@/lib/public-admissions-api";
import { buildWhatsAppHref, trackSchoolConversion } from "@/lib/website-api";
import type { PublicSiteBootstrap } from "@/lib/website-api";
import { useSchoolSiteContext } from "@/components/school-site/SchoolSiteContext";

type ProvisionalReceipt = {
  receipt_number: string;
  fee_category: string;
  receipt_type: string;
  status: string;
  amount_paid: number;
  currency: string;
  disclaimer?: string | null;
  issued_at?: string | null;
};

type PaymentOptions = {
  currency: string;
  application_fee: number;
  final_admission_fee: number;
  office_payment: {
    available: boolean;
    school_name: string;
    phone: string;
    address: string;
    instructions: string;
  };
  online_gateway: {
    available: boolean;
    supported_gateways: string[];
    status_message: string;
  };
  manual_payment: {
    available: boolean;
    supported_channels: string[];
    requires_admin_verification: boolean;
  };
};

type FeeQuote = {
  quote_id: string;
  academic_year: string;
  class_name: string;
  medium: string;
  channel: string;
  currency: string;
  line_items: Array<{ key: string; label: string; amount: string; discount_eligible: boolean }>;
  gross_total: string;
  discount_type: string;
  discount_pct: string;
  discount_amount: string;
  discounts_stacked: boolean;
  net_total: string;
};

type ApplyResult = {
  application_number: string;
  status: string;
  payment_status?: string;
  final_fee_payment_status?: string;
  class_name: string;
  academic_year: string;
  is_duplicate?: boolean;
  fee_quote?: FeeQuote | null;
  provisional_receipt?: ProvisionalReceipt;
  payment_options?: PaymentOptions;
  message: string;
};

type AdmissionSessionOption = {
  id: string;
  session_name: string;
  academic_year: string;
  classes: string[];
};

type ApplicationForm = {
  session_id: string;
  class_name: string;
  medium: "Bangla" | "English";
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
  medium: "Bangla",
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
  const searchParams = useSearchParams();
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
  const [optionsLoadError, setOptionsLoadError] = useState<{ kind: "timeout" | "unavailable"; message: string } | null>(null);
  const [optionsReloadKey, setOptionsReloadKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ApplyResult | null>(null);
  const [liveQuote, setLiveQuote] = useState<FeeQuote | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quoteLoadError, setQuoteLoadError] = useState<string | null>(null);
  const [quoteReloadKey, setQuoteReloadKey] = useState(0);
  const [manualChannel, setManualChannel] = useState("bKash");
  const [manualSender, setManualSender] = useState("");
  const [manualTxId, setManualTxId] = useState("");
  const [manualAmount, setManualAmount] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualError, setManualError] = useState("");
  const [manualSuccess, setManualSuccess] = useState<{ submission_id: string; payment_status: string; message: string } | null>(null);
  const [studentPhotoPreview, setStudentPhotoPreview] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const selectedSession = sessions.find((item) => item.id === form.session_id);
  const classes = selectedSession?.classes || [];
  const labels = isBn
    ? ["শিক্ষার্থী ও শ্রেণি", "অভিভাবকের তথ্য", "ঠিকানা ও পূর্ববর্তী শিক্ষা", "যাচাই ও জমা"]
    : ["Student & Class", "Guardian Details", "Address & Education", "Review & Submit"];

  useEffect(() => {
    const controller = new AbortController();
    setLoadingOptions(true);
    setOptionsLoadError(null);
    async function loadOptions() {
      const outcome = await fetchPublicAdmissionOptions(site.slug, {
        signal: controller.signal,
        timeoutMs: 8000,
        maxRetries: 2,
      });
      if (controller.signal.aborted || outcome.status === "aborted") return;

      if (outcome.status === "timeout" || outcome.status === "unavailable") {
        setOptionsLoadError({
          kind: outcome.status,
          message: outcome.error,
        });
        setSessions([]);
        setApplicationEnabled(false);
        setLoadingOptions(false);
        return;
      }

      const available = outcome.data.sessions;
      setSessions(available);
      setApplicationEnabled(outcome.data.application_enabled);
      if (available.length) {
        const qpSession = searchParams.get("session");
        const qpClass = searchParams.get("class");
        const qpMedium = searchParams.get("medium");
        const matchedSession = available.find((s) => s.id === qpSession) || available[0];
        const matchedClass =
          qpClass && matchedSession.classes.includes(qpClass)
            ? qpClass
            : matchedSession.classes[0] || "";
        const matchedMedium =
          qpMedium === "English" || qpMedium === "Bangla" ? qpMedium : "Bangla";
        setForm((current) => ({
          ...current,
          session_id: matchedSession.id,
          class_name: matchedClass,
          medium: matchedMedium,
        }));
      }
      setLoadingOptions(false);
    }
    void loadOptions();
    return () => {
      controller.abort();
    };
  }, [site.slug, optionsReloadKey, searchParams]);

  useEffect(() => {
    if (!form.session_id || !form.class_name) {
      setLiveQuote(null);
      setQuoteLoadError(null);
      setLoadingQuote(false);
      return;
    }
    const controller = new AbortController();
    setLoadingQuote(true);
    setQuoteLoadError(null);
    fetchPublicAdmissionQuote(
      {
        slug: site.slug,
        sessionId: form.session_id,
        className: form.class_name,
        medium: form.medium,
        channel: "ONLINE",
      },
      { signal: controller.signal, timeoutMs: 8000, maxRetries: 2 }
    )
      .then((outcome) => {
        if (controller.signal.aborted || outcome.status === "aborted") return;
        if (outcome.status === "ok") {
          setLiveQuote(outcome.data.quote ?? null);
          setQuoteLoadError(null);
        } else if (outcome.status === "empty") {
          setLiveQuote(null);
          setQuoteLoadError(null);
        } else {
          setLiveQuote(null);
          setQuoteLoadError(outcome.error);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingQuote(false);
      });
    return () => {
      controller.abort();
    };
  }, [form.session_id, form.class_name, form.medium, site.slug, quoteReloadKey]);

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

  async function submitManualPayment() {
    if (!result) return;
    setManualError("");
    if (manualSender.trim().length < 4 || manualTxId.trim().length < 4 || !manualAmount || Number(manualAmount) <= 0) {
      setManualError(isBn ? "প্রেরকের নম্বর, ট্রানজেকশন আইডি ও সঠিক পরিমাণ দিন।" : "Enter sender number, transaction ID and a positive payment amount.");
      return;
    }
    setManualSubmitting(true);
    try {
      let evidenceAssetId: string | undefined;
      if (manualFile) {
        const fd = new FormData();
        fd.append("application_number", result.application_number);
        fd.append("guardian_phone", form.guardian_phone);
        fd.append("file", manualFile);
        const evRes = await fetch(resolveApiUrl("/api/v1/public/site/admissions/manual-payment/evidence"), {
          method: "POST",
          body: fd,
        });
        const evData = await evRes.json().catch(() => null);
        if (!evRes.ok) {
          throw new Error(typeof evData?.detail === "string" ? evData.detail : "Could not upload payment evidence.");
        }
        evidenceAssetId = evData?.asset_id;
      }
      const res = await fetch(resolveApiUrl("/api/v1/public/site/admissions/manual-payment"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          application_number: result.application_number,
          guardian_phone: form.guardian_phone,
          fee_category: "APPLICATION_FEE",
          payment_channel: manualChannel,
          sender_number: manualSender.trim(),
          transaction_id: manualTxId.trim(),
          amount_paid: Number(manualAmount),
          evidence_asset_id: evidenceAssetId,
          notes: manualNotes.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(typeof data?.detail === "string" ? data.detail : "Manual payment submission failed.");
      }
      setManualSuccess(data);
    } catch (err) {
      setManualError(err instanceof Error ? err.message : "Manual payment submission failed.");
    } finally {
      setManualSubmitting(false);
    }
  }

  if (result) {
    const prov = result.provisional_receipt;
    const opts = result.payment_options;
    const waHref = helpWhatsapp
      ? `${helpWhatsapp}${helpWhatsapp.includes("?") ? "&" : "?"}text=${encodeURIComponent(
          isBn
            ? `আমার আবেদন নম্বর ${result.application_number}। আবেদন বিষয়ে জানতে চাই।`
            : `My admission application reference is ${result.application_number}. I would like an update.`
        )}`
      : "";
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 space-y-6">
        <section className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"><CheckCircle2 size={30} /></div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">{isBn ? "আবেদন গ্রহণ করা হয়েছে · অস্থায়ী রশিদ" : "Application Received · Provisional Receipt"}</p>
            <h1 className="mt-2 text-2xl font-extrabold text-[#173B67]">{isBn ? "আপনার ভর্তি আবেদন জমা হয়েছে।" : "Your admission application has been received."}</h1>
          </div>

          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                {isBn ? "অস্থায়ী রশিদ — চূড়ান্ত ভর্তি নয়" : "PROVISIONAL — Pending Payment & Office Verification"}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(result.application_number).catch(() => {});
                    setCopiedRef(true);
                    setTimeout(() => setCopiedRef(false), 2000);
                  }}
                  className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900"
                >
                  {copiedRef ? (isBn ? "কপি হয়েছে" : "Copied") : (isBn ? "রেফারেন্স কপি" : "Copy Reference")}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900"
                >
                  {isBn ? "প্রিন্ট রশিদ" : "Print Receipt"}
                </button>
              </div>
            </div>
            <div className="mt-4 flex flex-col sm:flex-row items-start gap-4">
              {studentPhotoPreview && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={studentPhotoPreview}
                  alt={`${form.student_name} passport photo`}
                  className="w-20 h-24 rounded-xl object-cover border-2 border-[#173B67]/20 bg-white shadow-xs shrink-0"
                />
              )}
              <div className="flex-1 grid gap-3 text-sm sm:grid-cols-2 w-full">
                <div><p className="text-xs font-semibold text-slate-500">{isBn ? "আবেদন রেফারেন্স" : "Application Reference"}</p><p className="font-mono text-lg font-extrabold text-[#173B67]">{result.application_number}</p></div>
                {prov?.receipt_number && (
                  <div><p className="text-xs font-semibold text-slate-500">{isBn ? "অস্থায়ী রশিদ নম্বর" : "Provisional Receipt No."}</p><p className="font-mono text-lg font-extrabold text-[#173B67]">{prov.receipt_number}</p></div>
                )}
                <div><p className="text-xs font-semibold text-slate-500">{isBn ? "শ্রেণি ও শিক্ষাবর্ষ" : "Class & Academic Year"}</p><p className="font-semibold text-slate-800">{result.class_name} · {result.academic_year}</p></div>
                <div><p className="text-xs font-semibold text-slate-500">{isBn ? "পেমেন্ট অবস্থা" : "Payment Status"}</p><p className="font-semibold text-amber-900">{manualSuccess?.payment_status || result.payment_status || "PENDING"}</p></div>
              </div>
            </div>
            <p className="mt-4 text-xs leading-5 text-amber-900">
              {prov?.disclaimer || result.message}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {waHref && (
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-[#477C68] px-5 py-2.5 text-sm font-bold text-white">{isBn ? "WhatsApp-এ যোগাযোগ" : "Contact on WhatsApp"}</a>
            )}
            <button type="button" onClick={() => router.push(href("/admissions"))} className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-700">{isBn ? "ভর্তি তথ্য" : "Admissions information"}</button>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-[#173B67]">{isBn ? "১. অফিস কাউন্টারে পেমেন্ট" : "1. Office Counter Payment"}</h2>
            <p className="mt-2 text-sm text-slate-600">{opts?.office_payment.instructions || (isBn ? "স্কুল অফিসে আপনার আবেদন রেফারেন্স দেখিয়ে পেমেন্ট সম্পন্ন করুন।" : "Visit the school admissions office with your application reference.")}</p>
            {(opts?.office_payment.phone || helpPhone) && (
              <p className="mt-2 text-xs font-semibold text-slate-700">{isBn ? "ফোন:" : "Office Phone:"} <a className="text-[#477C68] underline" href={`tel:${opts?.office_payment.phone || helpPhone}`}>{opts?.office_payment.phone || helpPhone}</a></p>
            )}
            {opts?.office_payment.address && (
              <p className="mt-1 text-xs text-slate-600">{opts.office_payment.address}</p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-[#173B67]">{isBn ? "২. অনলাইন পেমেন্ট গেটওয়ে" : "2. Online Payment Gateway"}</h2>
            <p className="mt-2 text-sm text-slate-600">
              {opts?.online_gateway.status_message || (isBn ? "অনলাইন পেমেন্ট গেটওয়ে বর্তমানে সক্রিয় নয়।" : "Online payment gateway is not currently active.")}
            </p>
            <div className="mt-3 inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              {opts?.online_gateway.available ? (isBn ? "লাইভ গেটওয়ে সক্রিয়" : "Live Gateway Active") : (isBn ? "গেটওয়ে নিষ্ক্রিয় — অফিস বা ম্যানুয়াল পেমেন্ট ব্যবহার করুন" : "Gateway Inactive — Use Office or Manual Payment")}
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-lg font-bold text-[#173B67]">{isBn ? "৩. ম্যানুয়াল পেমেন্ট প্রমাণ জমা দিন" : "3. Submit Manual Payment Evidence"}</h2>
          <p className="mt-1 text-sm text-slate-600">{isBn ? "বিকাশ, নগদ, রকেট বা ব্যাংক পেমেন্ট করার পর ট্রানজেকশন আইডি ও রশিদ জমা দিন। অফিস যাচাইয়ের পর পেমেন্ট নিশ্চিত হবে।" : "Submit your bKash, Nagad, Rocket, or Bank transfer details for verification. Payment is only confirmed after school office review."}</p>

          {manualSuccess ? (
            <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <p className="font-bold">{isBn ? "পেমেন্ট প্রমাণ যাচাইয়ের জন্য জমা হয়েছে।" : "Payment evidence submitted for review."}</p>
              <p className="mt-1 font-mono text-xs">{manualSuccess.submission_id} · Status: {manualSuccess.payment_status}</p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {manualError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{manualError}</div>}
              <div className="grid gap-4 sm:grid-cols-2">
                <label><span className={labelClass}>{isBn ? "পেমেন্ট চ্যানেল" : "Payment Channel"}</span><select className={fieldClass} value={manualChannel} onChange={(e) => setManualChannel(e.target.value)}>{(opts?.manual_payment.supported_channels || ["bKash", "Nagad", "Rocket", "Bank Transfer", "Office Counter"]).map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
                <label><span className={labelClass}>{isBn ? "প্রেরকের নম্বর *" : "Sender Number *"}</span><input className={fieldClass} value={manualSender} onChange={(e) => setManualSender(e.target.value)} placeholder="01XXXXXXXXX" /></label>
                <label><span className={labelClass}>{isBn ? "ট্রানজেকশন আইডি *" : "Transaction ID *"}</span><input className={fieldClass} value={manualTxId} onChange={(e) => setManualTxId(e.target.value)} placeholder="TRX / Ref ID" /></label>
                <label><span className={labelClass}>{isBn ? "পরিমাণ (BDT) *" : "Amount Paid (BDT) *"}</span><input className={fieldClass} type="number" min="1" step="0.01" value={manualAmount} onChange={(e) => setManualAmount(e.target.value)} placeholder="500" /></label>
                <label className="sm:col-span-2"><span className={labelClass}>{isBn ? "পেমেন্ট স্ক্রিনশট/রশিদ (ঐচ্ছিক, JPG/PNG/WebP/PDF, সর্বোচ্চ ৫MB)" : "Payment Screenshot / Receipt (Optional, JPG/PNG/WebP/PDF, max 5MB)"}</span><input className={fieldClass} type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={(e) => setManualFile(e.target.files?.[0] || null)} /></label>
                <label className="sm:col-span-2"><span className={labelClass}>{isBn ? "মন্তব্য (ঐচ্ছিক)" : "Notes (optional)"}</span><input className={fieldClass} value={manualNotes} onChange={(e) => setManualNotes(e.target.value)} /></label>
              </div>
              <button
                type="button"
                disabled={manualSubmitting}
                onClick={submitManualPayment}
                className="inline-flex items-center gap-2 rounded-xl bg-[#173B67] px-6 py-3 text-sm font-bold text-white disabled:opacity-60"
              >
                {manualSubmitting && <Loader2 className="animate-spin" size={16} />}
                {isBn ? "যাচাইয়ের জন্য জমা দিন" : "Submit for Verification"}
              </button>
            </div>
          )}
        </section>
      </main>
    );
  }

  if (loadingOptions) {
    return <div className="mx-auto flex min-h-[50vh] max-w-3xl items-center justify-center gap-3 px-4 text-sm text-slate-600"><Loader2 className="animate-spin" />{isBn ? "ভর্তি সেশনের তথ্য লোড হচ্ছে..." : "Loading available admission sessions..."}</div>;
  }

  if (optionsLoadError) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <section role="alert" className="rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-sm">
          <RefreshCw className="mx-auto mb-4 text-amber-600" size={36} />
          <h1 className="text-2xl font-bold text-[#173B67]">
            {optionsLoadError.kind === "timeout"
              ? (isBn ? "সার্ভার সাড়া দিতে সময় নিচ্ছে" : "Admissions service timed out")
              : (isBn ? "ভর্তি সেবা সাময়িকভাবে অনুপলব্ধ" : "Admissions service temporarily unavailable")}
          </h1>
          <p className="mt-3 text-sm leading-7 text-slate-600">
            {isBn
              ? "ভর্তি সেশনের তথ্য লোড করা যায়নি। কয়েক সেকেন্ড পর আবার চেষ্টা করুন অথবা স্কুল অফিসে যোগাযোগ করুন।"
              : optionsLoadError.message}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setOptionsReloadKey((k) => k + 1)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#173B67] px-5 py-3 text-sm font-bold text-white hover:bg-[#102c4e]"
            >
              <RefreshCw size={15} />
              {isBn ? "আবার চেষ্টা করুন" : "Retry loading sessions"}
            </button>
            {helpPhone && <a href={`tel:${helpPhone}`} className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700">{helpPhone}</a>}
            {helpWhatsapp && <a href={helpWhatsapp} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700">WhatsApp</a>}
          </div>
        </section>
      </main>
    );
  }

  if (!applicationEnabled || sessions.length === 0) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <section className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <ClipboardCheck className="mx-auto mb-4 text-[#477C68]" size={38} />
          <h1 className="text-2xl font-bold text-[#173B67]">{isBn ? "অনলাইন আবেদন বর্তমানে বন্ধ" : "Online applications are currently unavailable"}</h1>
          <p className="mt-3 text-sm leading-7 text-slate-600">{isBn ? "ভর্তি বিষয়ে জানতে স্কুল অফিসে যোগাযোগ করুন অথবা দ্রুত অনুসন্ধান জমা দিন।" : "Please contact the admissions office or submit a quick inquiry while the school configures an open admission session."}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {helpPhone && <a href={`tel:${helpPhone}`} className="rounded-xl bg-[#173B67] px-5 py-3 text-sm font-bold text-white">{helpPhone}</a>}
            {helpWhatsapp && <a href={helpWhatsapp} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700">WhatsApp</a>}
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
              <label><span className={labelClass}>{isBn ? "মাধ্যম *" : "Medium *"}</span><select className={fieldClass} value={form.medium} onChange={(e) => update("medium", e.target.value as ApplicationForm["medium"])}><option value="Bangla">{isBn ? "বাংলা মাধ্যম" : "Bangla Medium"}</option><option value="English">{isBn ? "ইংরেজি মাধ্যম" : "English Version"}</option></select></label>
              {loadingQuote && (
                <div className="sm:col-span-2 flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                  <Loader2 className="animate-spin text-[#477C68]" size={14} />
                  <span>{isBn ? "লাইভ ফি হিসাব লোড হচ্ছে..." : "Loading official fee quote..."}</span>
                </div>
              )}
              {!loadingQuote && quoteLoadError && (
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  <span>{isBn ? "লাইভ ফি হিসাব লোড করা যায়নি। আবেদন চালিয়ে যেতে পারেন বা আবার চেষ্টা করুন।" : "Live fee preview is temporarily unavailable. You may retry or continue your application."}</span>
                  <button
                    type="button"
                    onClick={() => setQuoteReloadKey((k) => k + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-bold text-amber-900"
                  >
                    <RefreshCw size={12} />
                    {isBn ? "আবার চেষ্টা" : "Retry"}
                  </button>
                </div>
              )}
              {liveQuote && (
                <div className="sm:col-span-2 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#173B67]">{isBn ? "লাইভ আনুমানিক ফি হিসাব" : "Live Fee Quote"} ({liveQuote.medium} · {liveQuote.class_name})</span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
                      {liveQuote.discount_type === "ONLINE_APPLICATION_DISCOUNT"
                        ? (isBn ? `অনলাইন ছাড় ${liveQuote.discount_pct}%` : `${liveQuote.discount_pct}% Online Discount`)
                        : `${liveQuote.discount_pct}% Discount`}
                    </span>
                  </div>
                  <div className="mt-2 grid gap-1 text-xs text-slate-700">
                    {liveQuote.line_items.map((li) => (
                      <div key={li.key} className="flex justify-between">
                        <span>{li.label}</span>
                        <span className="font-mono">৳{li.amount}</span>
                      </div>
                    ))}
                    <div className="flex justify-between border-t border-emerald-200 pt-1.5 font-semibold">
                      <span>{isBn ? "মোট (ছাড়ের আগে)" : "Gross Total"}</span>
                      <span className="font-mono">৳{liveQuote.gross_total}</span>
                    </div>
                    <div className="flex justify-between text-emerald-800">
                      <span>{isBn ? "ছাড় (একের বেশি ছাড় যোগ হয় না)" : "Discount (non-stacking)"}</span>
                      <span className="font-mono">-৳{liveQuote.discount_amount}</span>
                    </div>
                    <div className="flex justify-between text-sm font-extrabold text-[#173B67]">
                      <span>{isBn ? "প্রদেয় নিট ফি" : "Estimated Net Payable"}</span>
                      <span className="font-mono">৳{liveQuote.net_total} {liveQuote.currency}</span>
                    </div>
                  </div>
                </div>
              )}
              <label className="sm:col-span-2"><span className={labelClass}>{isBn ? "শিক্ষার্থীর পূর্ণ নাম *" : "Student's full name *"}</span><input className={fieldClass} value={form.student_name} onChange={(e) => update("student_name", e.target.value)} autoComplete="name" maxLength={200} /></label>
              <label><span className={labelClass}>{isBn ? "জন্মতারিখ *" : "Date of birth *"}</span><input className={fieldClass} type="date" value={form.date_of_birth} onChange={(e) => update("date_of_birth", e.target.value)} /></label>
              <label><span className={labelClass}>{isBn ? "লিঙ্গ *" : "Gender *"}</span><select className={fieldClass} value={form.gender} onChange={(e) => update("gender", e.target.value as ApplicationForm["gender"])}><option value="Male">{isBn ? "ছেলে" : "Male"}</option><option value="Female">{isBn ? "মেয়ে" : "Female"}</option><option value="Other">{isBn ? "অন্যান্য" : "Other"}</option></select></label>
              <div className="sm:col-span-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-wrap items-center gap-4">
                {studentPhotoPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={studentPhotoPreview}
                    alt="Student passport preview"
                    className="w-16 h-20 rounded-xl object-cover border border-slate-300 bg-white shrink-0"
                  />
                ) : (
                  <div className="w-16 h-20 rounded-xl border border-dashed border-slate-300 bg-white flex items-center justify-center text-[10px] text-slate-400 text-center px-1 shrink-0">
                    {isBn ? "পাসপোর্ট ছবি" : "Passport Photo"}
                  </div>
                )}
                <div className="flex-1 min-w-[200px] space-y-1">
                  <label className="block text-xs font-bold text-[#173B67]">
                    {isBn ? "শিক্ষার্থীর পাসপোর্ট সাইজ ছবি (ভর্তি রশিদে যুক্ত হবে)" : "Student Passport-Size Photo (included on admission receipt)"}
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f || f.size > 2 * 1024 * 1024) return;
                      const reader = new FileReader();
                      reader.onload = () => setStudentPhotoPreview(typeof reader.result === "string" ? reader.result : null);
                      reader.readAsDataURL(f);
                    }}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#173B67] file:text-white file:text-xs file:font-semibold"
                  />
                  <p className="text-[11px] text-slate-500">
                    {isBn ? "JPG/PNG, সর্বোচ্চ ২ মেগাবাইট।" : "JPG or PNG, max 2 MB."}
                  </p>
                </div>
              </div>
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
