"use client";

import React from "react";
import { ShieldCheck, Printer } from "lucide-react";

export interface StudentIdCardProps {
  schoolName: string;
  schoolLogoUrl?: string | null;
  schoolAddress?: string | null;
  studentName: string;
  studentIdCode: string;
  classNameLabel: string;
  section?: string | null;
  sessionLabel?: string;
  guardianPhone?: string | null;
  photoUrl?: string | null;
  showPrintButton?: boolean;
}

export default function StudentIdCard({
  schoolName,
  schoolLogoUrl,
  schoolAddress,
  studentName,
  studentIdCode,
  classNameLabel,
  section,
  sessionLabel = "2026-27",
  guardianPhone,
  photoUrl,
  showPrintButton = true,
}: StudentIdCardProps) {
  const initials = (studentName || "ST")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  return (
    <div className="space-y-3">
      <div className="w-full max-w-sm rounded-3xl overflow-hidden border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0f172a] shadow-xl">
        {/* Top Institutional Band */}
        <div className="bg-[#173B67] text-white px-5 py-4 flex items-center gap-3">
          {schoolLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={schoolLogoUrl}
              alt={schoolName}
              className="w-11 h-11 rounded-full object-cover border-2 border-[#D9A441] bg-white shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-full border-2 border-[#D9A441] bg-[#285C91] flex items-center justify-center font-bold text-xs shrink-0">
              {schoolName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="font-bold text-sm leading-tight truncate">{schoolName}</div>
            {schoolAddress && (
              <div className="text-[10px] text-white/75 truncate mt-0.5">{schoolAddress}</div>
            )}
            <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-[#D9A441]/20 text-[#F6D78F] text-[9px] font-bold uppercase tracking-wider">
              <ShieldCheck size={10} />
              <span>Student Identity Card</span>
            </div>
          </div>
        </div>

        {/* Body: Passport Photo & Details */}
        <div className="p-5 flex items-center gap-4">
          <div className="w-20 h-24 rounded-2xl overflow-hidden border-2 border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoUrl}
                alt={`${studentName} passport photo`}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-lg font-extrabold text-slate-500 dark:text-slate-300">
                {initials}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5 text-xs">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Student Name
              </div>
              <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                {studentName}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <div className="text-[10px] text-slate-400">Student ID</div>
                <div className="font-mono font-bold text-slate-800 dark:text-slate-200 truncate">
                  {studentIdCode}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Class</div>
                <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {classNameLabel}
                  {section ? ` (${section})` : ""}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="text-[10px] text-slate-400">Session</div>
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  {sessionLabel}
                </div>
              </div>
              {guardianPhone && (
                <div>
                  <div className="text-[10px] text-slate-400">Emergency</div>
                  <div className="font-mono font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {guardianPhone}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Strip */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
          <span>Verified Digital ID</span>
          <span className="font-mono">ID #{studentIdCode}</span>
        </div>
      </div>

      {showPrintButton && (
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 print:hidden"
        >
          <Printer size={13} />
          <span>Print Student ID Card</span>
        </button>
      )}
    </div>
  );
}
