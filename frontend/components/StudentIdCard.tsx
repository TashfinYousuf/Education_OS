"use client";

import React from "react";
import { Printer } from "lucide-react";

export interface StudentIdCardProps {
  schoolName: string;
  schoolLogoUrl?: string | null;
  schoolAddress?: string | null;
  studentName: string;
  studentIdCode: string;
  classNameLabel: string;
  section?: string | null;
  rollNumber?: string | null;
  bloodGroup?: string | null;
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
  rollNumber,
  bloodGroup,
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
    <div className="space-y-4 font-sans">
      {/* Authentic Bangladeshi Institutional Portrait Student ID Card */}
      <div className="w-full max-w-[320px] rounded-2xl overflow-hidden border border-slate-300 bg-white text-slate-900 shadow-lg print:shadow-none">
        {/* Institutional Navy Header + Gold Trim */}
        <div className="bg-[#173B67] text-white px-4 pt-4 pb-3 text-center border-b-4 border-[#D9A441]">
          <div className="flex items-center justify-center gap-2.5">
            {schoolLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={schoolLogoUrl}
                alt={schoolName}
                className="w-10 h-10 rounded-full object-cover border-2 border-[#D9A441] bg-white shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full border-2 border-[#D9A441] bg-[#285C91] flex items-center justify-center font-bold text-xs shrink-0">
                {schoolName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="text-left min-w-0">
              <div className="font-extrabold text-[13px] leading-tight uppercase tracking-wide">
                {schoolName}
              </div>
              {schoolAddress && (
                <div className="text-[10px] text-white/80 truncate mt-0.5">{schoolAddress}</div>
              )}
            </div>
          </div>
          <div className="mt-2 inline-block px-3 py-0.5 rounded-full bg-[#D9A441] text-[#0f2645] text-[10px] font-extrabold uppercase tracking-widest">
            Student Identity Card
          </div>
        </div>

        {/* Center Passport Photo */}
        <div className="px-5 pt-4 pb-2 flex flex-col items-center">
          <div className="w-24 h-28 rounded-xl overflow-hidden border-2 border-[#173B67]/30 bg-slate-100 flex items-center justify-center shadow-xs">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoUrl}
                alt={`${studentName} passport photo`}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xl font-extrabold text-[#173B67]/60">{initials}</span>
            )}
          </div>
          <h3 className="mt-2.5 text-base font-extrabold text-[#173B67] text-center leading-tight">
            {studentName}
          </h3>
          <p className="text-[11px] font-semibold text-slate-500">
            {classNameLabel}
            {section ? ` · Section ${section}` : ""}
            {rollNumber ? ` · Roll ${rollNumber}` : ""}
          </p>
        </div>

        {/* Structured Details Table */}
        <div className="px-5 py-3 text-[11px] space-y-1.5 border-t border-slate-100">
          <div className="flex justify-between">
            <span className="text-slate-500 font-medium">Student ID</span>
            <span className="font-mono font-bold text-slate-900">{studentIdCode}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 font-medium">Academic Session</span>
            <span className="font-semibold text-slate-900">{sessionLabel}</span>
          </div>
          {bloodGroup && (
            <div className="flex justify-between">
              <span className="text-slate-500 font-medium">Blood Group</span>
              <span className="font-bold text-rose-700">{bloodGroup}</span>
            </div>
          )}
          {guardianPhone && (
            <div className="flex justify-between">
              <span className="text-slate-500 font-medium">Guardian Contact</span>
              <span className="font-mono font-semibold text-slate-900">{guardianPhone}</span>
            </div>
          )}
        </div>

        {/* Footer Signature Strip */}
        <div className="px-5 py-3 bg-[#FAF9F5] border-t border-slate-200 flex items-end justify-between text-[10px] text-slate-500">
          <div>
            <div className="font-semibold text-slate-700">Valid: {sessionLabel}</div>
            <div className="text-[9px]">If found, please return to school office.</div>
          </div>
          <div className="text-right">
            <div className="w-20 border-b border-slate-400 mb-1" />
            <span className="font-semibold text-slate-700">Principal</span>
          </div>
        </div>
      </div>

      {showPrintButton && (
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#173B67] hover:bg-[#285C91] text-white text-xs font-semibold shadow-xs transition-colors print:hidden"
        >
          <Printer size={14} />
          <span>Print Student ID Card</span>
        </button>
      )}
    </div>
  );
}
