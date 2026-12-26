"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  LifeBuoy,
  BookOpen,
  Search,
  Mail,
  Phone,
  ArrowRight,
  ShieldCheck,
  GraduationCap,
  Users,
  Wallet,
  Globe,
  UserPlus,
  Send,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import PublicNavbar from "@/components/public/PublicNavbar";
import PublicFooter from "@/components/public/PublicFooter";
import { resolveApiUrl } from "@/lib/api-client";

interface GuideItem {
  id: string;
  category: string;
  title: string;
  summary: string;
  steps: string[];
  href: string;
}

const HELP_GUIDES: GuideItem[] = [
  {
    id: "admin-admissions",
    category: "Admissions",
    title: "Managing Online Admissions & Fee Quotes",
    summary: "Configure 2026-27 sessions, prospectus fee matrices, online vs standard discounts, and manual/office payment verification.",
    steps: [
      "Open Dashboard -> Admissions -> Sessions and verify your active session is OPEN.",
      "Publish your verified class-wise fee schedule and discount eligibility.",
      "Review submitted applications, verify manual payment screenshots or office receipts, and issue final admission receipts.",
    ],
    href: "/dashboard/admissions",
  },
  {
    id: "website-cms",
    category: "Website & CMS",
    title: "Institutional Website, Media Library & Custom Domains",
    summary: "Publish notices, gallery albums, leadership profiles, and verify custom domains via DNS TXT.",
    steps: [
      "Open Dashboard -> Website & CMS to edit school identity, hero slides, notices, and gallery media.",
      "Open Settings -> Domains & Branding to add your custom domain and verify the DNS TXT record.",
      "Use Preview before publishing changes to your live institutional website.",
    ],
    href: "/dashboard/website",
  },
  {
    id: "billing-packages",
    category: "Billing & Packages",
    title: "Subscriptions, Grace Period & Public Website Isolation",
    summary: "Understand trial states, grace periods, invoices, and why your public school website stays online during renewals.",
    steps: [
      "Open Dashboard -> Settings -> Billing to check active plan status and renewal dates.",
      "Trial or package expiry places administrative tools in safe read-only mode without deleting school records or taking down your public website.",
      "Submit renewal payment proof or apply an owner-issued voucher code to restore full administrative access.",
    ],
    href: "/pricing",
  },
  {
    id: "teacher-workflow",
    category: "Teachers",
    title: "Attendance, Daily Diary & Exam Marks",
    summary: "Record daily class attendance (with offline sync), publish class diary updates, and submit exam marks.",
    steps: [
      "Select your assigned class and section from Dashboard -> Daily Attendance.",
      "Use Teacher Diary or Voice Diary AI for structured lesson notes.",
      "Enter subject marks under Exams & Results according to your institution's grading scheme.",
    ],
    href: "/dashboard",
  },
  {
    id: "guardian-student",
    category: "Guardians & Students",
    title: "Account Activation, Linked Children & Learning Studio",
    summary: "Activate student or guardian accounts securely and access attendance, results, and fee receipts.",
    steps: [
      "Use the single-use activation link provided by your school administrator to set your password.",
      "Sign in at /login to view only your verified linked student records.",
      "Students can access syllabus-aligned study tools inside Learning Studio.",
    ],
    href: "/login",
  },
  {
    id: "security-recovery",
    category: "Security & Recovery",
    title: "MFA Enrollment, Password Reset & Data Privacy",
    summary: "Protect administrative accounts with TOTP MFA, recover forgotten passwords, and report security issues.",
    steps: [
      "Enable TOTP MFA under Dashboard -> Profile & Security for administrative accounts.",
      "Use /forgot-password for self-service password reset links.",
      "Report suspected security vulnerabilities directly to security@educationosbd.com.",
    ],
    href: "/security",
  },
];

const FAQ_ITEMS = [
  {
    q: "Will my school's public website go offline if our free trial or subscription expires?",
    a: "No. EducationOS separates public school website availability and admission lead capture from SaaS subscription expiry. Administrative features enter safe read-only protection while your published institutional site stays live.",
  },
  {
    q: "How do guardians apply online and get the online admission discount?",
    a: "Guardians open your school's official domain (for example, your school's /admissions page), select the active session, class, and medium, review the official fee breakdown, and submit their application to receive a unique provisional receipt.",
  },
  {
    q: "Can one school see another school's students, finances, or CMS media?",
    a: "No. EducationOS enforces server-side tenant authorization, PostgreSQL Row Level Security (RLS), and tenant-scoped private storage for sensitive records and payment evidence.",
  },
  {
    q: "How do I escalate an urgent technical or billing issue to a human engineer?",
    a: "Submit a tracked support ticket below or email our verified platform support desk directly. You will immediately receive a ticket reference ID.",
  },
];

export default function SupportPage() {
  const [supportEmail, setSupportEmail] = useState("admin@educationosbd.com");
  const [supportPhone, setSupportPhone] = useState("+8801705587837");
  const [supportHours, setSupportHours] = useState("Saturday - Thursday, 9:00 AM - 6:00 PM (Asia/Dhaka)");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");

  // Real ticket submission state (wired to /api/v1/platform/public/feedback)
  const [ticketForm, setTicketForm] = useState({
    name: "",
    contact: "",
    category: "SUPPORT",
    subject: "",
    message: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [ticketError, setTicketError] = useState("");
  const [createdTicketId, setCreatedTicketId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(resolveApiUrl("/api/v1/platform/public/support-profile"), { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (data.support_email) setSupportEmail(data.support_email);
        if (data.support_phone) setSupportPhone(data.support_phone);
        if (data.support_hours) setSupportHours(data.support_hours);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(HELP_GUIDES.map((g) => g.category)))],
    []
  );

  const filteredGuides = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return HELP_GUIDES.filter((g) => {
      if (selectedCategory !== "All" && g.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.summary.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.steps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, selectedCategory]);

  const handleTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTicketError("");
    setSubmitting(true);
    try {
      const res = await fetch(resolveApiUrl("/api/v1/platform/public/feedback"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          category: ticketForm.category,
          severity: "MEDIUM",
          subject: ticketForm.subject.trim(),
          message: ticketForm.message.trim(),
          reporter_name: ticketForm.name.trim(),
          reporter_contact: ticketForm.contact.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg =
          typeof data?.detail === "string"
            ? data.detail
            : "Could not create support ticket. Please email us directly.";
        throw new Error(msg);
      }
      setCreatedTicketId(data?.ticket_id || "LOGGED");
      setTicketForm({ name: "", contact: "", category: "SUPPORT", subject: "", message: "" });
    } catch (err) {
      setTicketError(err instanceof Error ? err.message : "Could not create support ticket.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="eos-public-surface min-h-screen bg-slate-950 text-white font-sans transition-colors">
      <PublicNavbar />

      <main className="pt-32 pb-24 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-16">
        {/* Header & Search */}
        <section className="text-center max-w-3xl mx-auto space-y-5">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold">
            <LifeBuoy size={14} />
            <span>EducationOS Central Support &amp; Help Center</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white tracking-tight">
            Documentation, Guides &amp; Direct Support
          </h1>
          <p className="text-slate-400 text-base sm:text-lg leading-relaxed">
            Search role-specific manuals for administrators, teachers, guardians, and students, or submit a tracked support ticket to our platform team.
          </p>

          <div className="relative max-w-xl mx-auto pt-2">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 mt-1 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search admissions, custom domains, billing, MFA, attendance..."
              aria-label="Search help guides"
              className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </section>

        {/* Verified Platform Support Channels */}
        <section className="grid sm:grid-cols-3 gap-5">
          <div className="p-6 rounded-3xl bg-slate-900/70 border border-slate-800 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
              <Mail size={22} />
            </div>
            <h2 className="text-lg font-bold text-white">Official Platform Email</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Verified platform support desk for onboarding, billing, and technical escalation.
            </p>
            <a
              href={`mailto:${supportEmail}`}
              className="text-indigo-400 hover:text-indigo-300 text-sm font-semibold inline-flex items-center gap-1 font-mono"
            >
              <span>{supportEmail}</span>
              <ArrowRight size={14} />
            </a>
          </div>

          <div className="p-6 rounded-3xl bg-slate-900/70 border border-slate-800 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
              <Phone size={22} />
            </div>
            <h2 className="text-lg font-bold text-white">Direct Phone / WhatsApp</h2>
            <p className="text-xs text-slate-400 leading-relaxed">{supportHours}</p>
            <a
              href={`tel:${supportPhone}`}
              className="text-emerald-400 hover:text-emerald-300 text-sm font-semibold inline-flex items-center gap-1 font-mono"
            >
              <span>{supportPhone}</span>
              <ArrowRight size={14} />
            </a>
          </div>

          <div className="p-6 rounded-3xl bg-slate-900/70 border border-slate-800 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-400 flex items-center justify-center">
              <BookOpen size={22} />
            </div>
            <h2 className="text-lg font-bold text-white">Platform Documentation</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Browse technical references, security architecture, and onboarding checklists.
            </p>
            <Link
              href="/docs"
              className="text-blue-400 hover:text-blue-300 text-sm font-semibold inline-flex items-center gap-1"
            >
              <span>Open Docs</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </section>

        {/* Searchable Role & Module Guides */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-2xl font-bold text-white">User Manuals &amp; Step-by-Step Guides</h2>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    selectedCategory === cat
                      ? "bg-indigo-600 border-indigo-500 text-white"
                      : "bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filteredGuides.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-sm text-slate-400">
              No guides matched &ldquo;{searchQuery}&rdquo;. Try another keyword or submit a support ticket below.
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-6">
              {filteredGuides.map((guide) => (
                <article
                  key={guide.id}
                  className="p-6 rounded-3xl bg-slate-900/60 border border-slate-800 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                      {guide.category === "Admissions" && <UserPlus size={12} />}
                      {guide.category === "Website & CMS" && <Globe size={12} />}
                      {guide.category === "Billing & Packages" && <Wallet size={12} />}
                      {guide.category === "Teachers" && <GraduationCap size={12} />}
                      {guide.category === "Guardians & Students" && <Users size={12} />}
                      {guide.category === "Security & Recovery" && <ShieldCheck size={12} />}
                      <span>{guide.category}</span>
                    </span>
                    <h3 className="text-lg font-bold text-white">{guide.title}</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">{guide.summary}</p>
                    <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-300 pt-1">
                      {guide.steps.map((step, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <div className="pt-2">
                    <Link
                      href={guide.href}
                      className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1"
                    >
                      <span>Open module</span>
                      <ArrowRight size={13} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Frequently Asked Questions */}
        <section className="space-y-5">
          <h2 className="text-2xl font-bold text-white">Frequently Asked Questions</h2>
          <div className="grid md:grid-cols-2 gap-4">
            {FAQ_ITEMS.map((item, idx) => (
              <div key={idx} className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-2">
                <h3 className="text-sm font-bold text-white">{item.q}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Direct Support Ticket Submission */}
        <section className="p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-6">
          <div className="flex items-start gap-3">
            <AlertCircle size={20} className="text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-xl font-bold text-white">Submit a Support Ticket</h2>
              <p className="text-xs text-slate-400 mt-1">
                Need human escalation? Submit your request directly to the EducationOS support queue or visit our{" "}
                <Link href="/contact" className="text-indigo-400 underline">
                  contact page
                </Link>
                .
              </p>
            </div>
          </div>

          {createdTicketId ? (
            <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                <CheckCircle2 size={18} />
                <span>Support Ticket Logged</span>
              </div>
              <p className="text-xs text-slate-300">
                Reference ID: <span className="font-mono text-white font-bold">{createdTicketId}</span>
              </p>
              <button
                type="button"
                onClick={() => setCreatedTicketId(null)}
                className="mt-2 px-4 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-white hover:bg-slate-700"
              >
                Submit another ticket
              </button>
            </div>
          ) : (
            <form onSubmit={handleTicketSubmit} className="space-y-4">
              {ticketError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
                  {ticketError}
                </div>
              )}
              <div className="grid sm:grid-cols-3 gap-4">
                <input
                  type="text"
                  required
                  value={ticketForm.name}
                  onChange={(e) => setTicketForm({ ...ticketForm, name: e.target.value })}
                  placeholder="Your Name *"
                  className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <input
                  type="text"
                  required
                  value={ticketForm.contact}
                  onChange={(e) => setTicketForm({ ...ticketForm, contact: e.target.value })}
                  placeholder="Email or Phone *"
                  className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <select
                  value={ticketForm.category}
                  onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
                  aria-label="Support Category"
                  className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="SUPPORT">Technical Support</option>
                  <option value="BILLING">Billing &amp; Subscription</option>
                  <option value="ADMISSIONS">Admissions &amp; Website</option>
                  <option value="SECURITY">Security / Account Recovery</option>
                </select>
              </div>
              <input
                type="text"
                required
                value={ticketForm.subject}
                onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                placeholder="Subject *"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <textarea
                rows={4}
                required
                value={ticketForm.message}
                onChange={(e) => setTicketForm({ ...ticketForm, message: e.target.value })}
                placeholder="Describe your issue, affected page, and any reference number..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-sm font-bold text-white transition-colors"
              >
                <span>{submitting ? "Submitting Ticket..." : "Create Support Ticket"}</span>
                <Send size={15} />
              </button>
            </form>
          )}
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
