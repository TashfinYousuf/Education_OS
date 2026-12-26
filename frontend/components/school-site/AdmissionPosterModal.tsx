"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { X, ArrowRight, Sparkles } from "lucide-react";

export const ADMISSION_POSTER_SESSION_KEY = "educationos_school_admission_poster_seen_v1";
// Auto-expire campaign popup after March 31, 2027 (Asia/Dhaka)
export const ADMISSION_POSTER_EXPIRY_ISO = "2027-03-31T23:59:59+06:00";

interface AdmissionPosterModalProps {
  posterUrl?: string | null;
  schoolName: string;
  applyHref: string;
  isBn?: boolean;
}

export default function AdmissionPosterModal({
  posterUrl,
  schoolName,
  applyHref,
  isBn = false,
}: AdmissionPosterModalProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!posterUrl) return;
    const now = Date.now();
    const expiry = Date.parse(ADMISSION_POSTER_EXPIRY_ISO);
    if (Number.isFinite(expiry) && now > expiry) return;

    try {
      if (window.sessionStorage.getItem(ADMISSION_POSTER_SESSION_KEY) === "1") {
        return;
      }
      window.sessionStorage.setItem(ADMISSION_POSTER_SESSION_KEY, "1");
    } catch {
      // Ignore private browsing storage restrictions
    }

    const timer = window.setTimeout(() => setOpen(true), 500);
    return () => window.clearTimeout(timer);
  }, [posterUrl]);

  if (!open || !posterUrl) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${schoolName} Admission Notice`}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={() => setOpen(false)}
    >
      <div
        className="relative w-full max-w-lg rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close admission banner"
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-slate-950/80 hover:bg-slate-900 text-white flex items-center justify-center shadow-lg transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-amber-400"
        >
          <X size={18} />
        </button>

        {/* Official Admission Poster */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={posterUrl}
          alt={`${schoolName} Admission 2026-27`}
          className="w-full max-h-[70vh] object-contain bg-[#0e2a4d]"
        />

        {/* Bottom Action Bar */}
        <div className="p-4 bg-[#173B67] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs leading-snug">
            <div className="font-bold flex items-center gap-1.5 text-[#F6D78F]">
              <Sparkles size={13} />
              <span>{isBn ? "অনলাইন ভর্তি আবেদন চলছে" : "Online Admissions Open"}</span>
            </div>
            <div className="text-[11px] text-white/80">
              {isBn ? "অনলাইন আবেদনে বিশেষ ছাড় ও তাৎক্ষণিক রসিদ" : "Apply online now for instant provisional receipt"}
            </div>
          </div>
          <Link
            href={applyHref}
            onClick={() => setOpen(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D9A441] hover:bg-[#e5b352] text-[#0f2645] text-xs font-extrabold shadow-md transition-colors shrink-0"
          >
            <span>{isBn ? "অনলাইনে আবেদন করুন" : "Apply Online Now"}</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  );
}
