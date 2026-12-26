"use client";

import React from "react";
import { CheckCircle2, X, Printer } from "lucide-react";

export interface ActionSuccessDetail {
  label: string;
  value: string;
}

interface ActionSuccessModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  referenceLabel?: string;
  referenceId?: string | null;
  details?: ActionSuccessDetail[];
  onClose: () => void;
  onPrint?: () => void;
  primaryLabel?: string;
  onPrimary?: () => void;
}

export default function ActionSuccessModal({
  open,
  title,
  subtitle,
  referenceLabel = "Reference ID",
  referenceId,
  details = [],
  onClose,
  onPrint,
  primaryLabel = "Done",
  onPrimary,
}: ActionSuccessModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white dark:bg-[#111318] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 text-center space-y-4">
          <div className="flex justify-end -mt-2 -mr-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close confirmation"
              className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
            >
              <X size={16} />
            </button>
          </div>

          <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 size={28} />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
                {subtitle}
              </p>
            )}
          </div>

          {referenceId && (
            <div className="inline-flex flex-col items-center px-4 py-2 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                {referenceLabel}
              </span>
              <span className="font-mono text-sm font-bold text-slate-900 dark:text-white select-all">
                {referenceId}
              </span>
            </div>
          )}

          {details.length > 0 && (
            <div className="text-left rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-200/70 dark:divide-white/5 text-xs">
              {details.map((item, idx) => (
                <div key={idx} className="px-3.5 py-2 flex items-center justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400">{item.label}</span>
                  <span className="font-semibold text-slate-900 dark:text-white text-right">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-2">
            {onPrint && (
              <button
                type="button"
                onClick={onPrint}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
              >
                <Printer size={14} />
                <span>Print Receipt</span>
              </button>
            )}
            <button
              type="button"
              onClick={onPrimary || onClose}
              className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
            >
              {primaryLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
