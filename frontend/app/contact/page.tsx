"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Mail, Phone, MapPin, Send, CheckCircle2, School } from "lucide-react";
import PublicNavbar from "@/components/public/PublicNavbar";
import PublicFooter from "@/components/public/PublicFooter";
import { resolveApiUrl } from "@/lib/api-client";

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [supportProfile, setSupportProfile] = useState<{
    support_email: string;
    support_phone: string;
    office_address: string | null;
    support_hours: string;
  }>({
    support_email: "admin@educationosbd.com",
    support_phone: "+8801705587837",
    office_address: null,
    support_hours: "Saturday - Thursday, 9:00 AM - 6:00 PM (Asia/Dhaka)",
  });
  const [formData, setFormData] = useState({
    name: "",
    institutionName: "",
    role: "principal",
    email: "",
    phone: "",
    institutionType: "school",
    message: ""
  });

  useEffect(() => {
    let cancelled = false;
    fetch(resolveApiUrl("/api/v1/platform/public/support-profile"), { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setSupportProfile({
          support_email: data.support_email || "admin@educationosbd.com",
          support_phone: data.support_phone || "+8801705587837",
          office_address: data.office_address || null,
          support_hours: data.support_hours || "Saturday - Thursday, 9:00 AM - 6:00 PM (Asia/Dhaka)",
        });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    setSubmitting(true);
    try {
      const res = await fetch(resolveApiUrl("/api/v1/platform/public/feedback"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          category: "SUPPORT",
          severity: "LOW",
          subject: `Inquiry from ${formData.institutionName || formData.name}`,
          message: `Role: ${formData.role} | Type: ${formData.institutionType} | Phone: ${formData.phone}\n\n${formData.message}`,
          reporter_name: formData.name,
          reporter_contact: formData.email || formData.phone,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(typeof data?.detail === "string" ? data.detail : "Unable to submit inquiry. Please email us directly.");
      }
      setTicketId(data?.ticket_id || null);
      setSubmitted(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Unable to submit inquiry.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="eos-public-surface min-h-screen bg-slate-950 text-white font-sans transition-colors">
      <PublicNavbar />

      <main className="pt-36 pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-16">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold mb-4">
            <Mail size={14} />
            <span>Campus Inquiries & Demonstrations</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white mb-4 tracking-tight">
            Connect with Our Educational Advisory Team
          </h1>
          <p className="text-slate-400 text-base sm:text-lg leading-relaxed">
            Schedule a personalized walkthrough for your board of trustees, principal, or administrative committee.
          </p>
        </div>

        <div className="grid lg:grid-cols-3 gap-12 items-start">
          {/* Contact Details */}
          <div className="p-8 rounded-3xl bg-slate-900/60 border border-slate-800 space-y-8">
            <div>
              <h2 className="text-xl font-bold text-white mb-4">Institutional Inquiries</h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Our specialists are available Sunday through Thursday, 9:00 AM to 6:00 PM (BST) for campus consultations and deployment planning.
              </p>
            </div>

            <div className="space-y-4 text-sm text-slate-300">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center shrink-0">
                  <Phone size={18} />
                </div>
                <div>
                  <div className="text-xs text-slate-400 font-medium">Direct Telephone / WhatsApp</div>
                  <a href={`tel:${supportProfile.support_phone}`} className="font-semibold text-white hover:text-indigo-300">
                    {supportProfile.support_phone}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center shrink-0">
                  <Mail size={18} />
                </div>
                <div>
                  <div className="text-xs text-slate-400 font-medium">Official Email</div>
                  <a href={`mailto:${supportProfile.support_email}`} className="font-semibold text-white hover:text-indigo-300">
                    {supportProfile.support_email}
                  </a>
                </div>
              </div>

              {supportProfile.office_address && (
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                    <MapPin size={18} />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 font-medium">Office Address</div>
                    <div className="font-semibold text-white">{supportProfile.office_address}</div>
                  </div>
                </div>
              )}
              <p className="text-xs text-slate-400 pt-2">{supportProfile.support_hours}</p>
            </div>
          </div>

          {/* Form */}
          <div className="lg:col-span-2 p-8 sm:p-10 rounded-3xl bg-slate-900 border border-slate-800">
            {submitted ? (
              <div className="text-center py-12 space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 size={32} />
                </div>
                <h3 className="text-2xl font-bold text-white">Inquiry Received</h3>
                {ticketId && (
                  <p className="font-mono text-xs text-emerald-300">Reference: {ticketId}</p>
                )}
                <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
                  Thank you, <span className="text-white font-semibold">{formData.name}</span>. Your inquiry has been logged for our team to follow up at <span className="text-white font-semibold">{formData.email}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="px-6 py-2.5 rounded-xl bg-slate-800 text-xs font-semibold text-slate-300 hover:text-white"
                >
                  Send another inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                {submitError && (
                  <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                    {submitError}
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                      Your Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g. Professor Rafiqul Islam"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                      Institution Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.institutionName}
                      onChange={(e) => setFormData({ ...formData, institutionName: e.target.value })}
                      placeholder="e.g. Cumilla Zilla Model School"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="e.g. principal@school.edu.bd"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                      Mobile / WhatsApp Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="e.g. +880 1711-000000"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                      Your Role
                    </label>
                    <select
                      value={formData.role}
                      onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="principal">Principal / Headmaster</option>
                      <option value="founder">Founder / Trustee Member</option>
                      <option value="director">Coaching Director</option>
                      <option value="coordinator">Academic Coordinator</option>
                      <option value="accountant">Accounts Officer</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                      Institution Category
                    </label>
                    <select
                      value={formData.institutionType}
                      onChange={(e) => setFormData({ ...formData, institutionType: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="school">School Campus</option>
                      <option value="college">Higher Secondary / College</option>
                      <option value="academy">Coaching Center / Academy</option>
                      <option value="madrasa">Madrasa Campus</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                    Message / Specific Operational Goals
                  </label>
                  <textarea
                    rows={4}
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    placeholder="Tell us about your student body size, current challenges with fee collection, or NCTB grading requirements..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed shadow-lg shadow-indigo-600/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  <span>{submitting ? "Submitting..." : "Submit Institutional Inquiry"}</span>
                  <Send size={16} />
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

