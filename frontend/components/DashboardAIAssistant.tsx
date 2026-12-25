"use client";

import React, { useState } from "react";
import {
  Sparkles,
  X,
  Send,
  Paperclip,
  LifeBuoy,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { fetchWithTenant } from "@/lib/api-client";
import { useLanguage } from "@/components/providers";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  blocked?: boolean;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;

export default function DashboardAIAssistant({ userRole }: { userRole: string }) {
  const { language } = useLanguage();
  const isBn = language === "BN";

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: isBn
        ? "স্বাগতম! আমি EducationOS সহকারী। আপনার অনুমোদিত কাজের ধরন অনুযায়ী প্রশ্ন করুন।"
        : "Welcome! I am the EducationOS Assistant. Ask me about your authorized EducationOS workflows and insights.",
    },
  ]);

  const [attachment, setAttachment] = useState<{ filename: string; excerpt: string } | null>(null);
  const [uploadError, setUploadError] = useState("");

  // Human escalation drawer state
  const [showEscalate, setShowEscalate] = useState(false);
  const [escalateSubject, setEscalateSubject] = useState("");
  const [escalateMessage, setEscalateMessage] = useState("");
  const [escalating, setEscalating] = useState(false);
  const [ticketResult, setTicketResult] = useState<{
    ticket_id: string;
    support_email: string;
    support_phone: string;
  } | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError("");
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setUploadError(isBn ? "ফাইল ৫ মেগাবাইটের বেশি হতে পারবে না।" : "File exceeds the 5 MB limit.");
      return;
    }
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetchWithTenant("/api/v1/ai/assistant/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setUploadError(typeof data?.detail === "string" ? data.detail : "File rejected.");
        return;
      }
      setAttachment({ filename: data.filename, excerpt: data.excerpt });
    } catch {
      setUploadError("Could not validate attachment.");
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setInput("");
    setSending(true);
    try {
      const res = await fetchWithTenant("/api/v1/ai/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          language,
          attachment_excerpt: attachment?.excerpt || null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const errText =
          typeof data?.detail === "string" ? data.detail : "Assistant is temporarily unavailable.";
        setMessages((prev) => [...prev, { role: "assistant", text: errText, blocked: true }]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: data.reply || "No response received.",
            blocked: data.status === "blocked" || data.status === "out_of_scope",
          },
        ]);
      }
      setAttachment(null);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: "Network error contacting EducationOS Assistant.", blocked: true },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleEscalate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!escalateSubject.trim() || !escalateMessage.trim() || escalating) return;
    setEscalating(true);
    try {
      const res = await fetchWithTenant("/api/v1/ai/assistant/escalate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: escalateSubject.trim(),
          message: escalateMessage.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ticket_id) {
        setTicketResult({
          ticket_id: data.ticket_id,
          support_email: data.support_email || "admin@educationosbd.com",
          support_phone: data.support_phone || "+8801705587837",
        });
        setEscalateSubject("");
        setEscalateMessage("");
      }
    } finally {
      setEscalating(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-30 print:hidden">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open EducationOS AI Assistant"
          className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xl shadow-indigo-600/30 transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-indigo-400"
        >
          <Sparkles size={16} />
          <span className="hidden sm:inline">{isBn ? "সহকারী AI" : "EducationOS AI"}</span>
        </button>
      ) : (
        <div
          role="dialog"
          aria-label="EducationOS AI Assistant"
          className="w-[calc(100vw-2rem)] sm:w-96 max-h-[80vh] flex flex-col rounded-3xl bg-white dark:bg-[#111216] border border-gray-200 dark:border-white/10 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-indigo-600 text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles size={16} className="shrink-0" />
              <div className="truncate">
                <div className="text-xs font-bold truncate">EducationOS Assistant</div>
                <div className="text-[10px] text-indigo-100 flex items-center gap-1">
                  <ShieldCheck size={11} />
                  <span className="uppercase font-mono">{userRole}</span>
                  <span>&bull; Read-only</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowEscalate((v) => !v);
                  setTicketResult(null);
                }}
                title="Escalate to Human Support"
                aria-label="Escalate to Human Support"
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors"
              >
                <LifeBuoy size={15} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Assistant"
                className="p-1.5 rounded-lg hover:bg-white/15 transition-colors"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {showEscalate ? (
            <div className="p-4 space-y-3 overflow-y-auto text-xs">
              <h4 className="font-bold text-gray-900 dark:text-white">
                {isBn ? "হিউম্যান সাপোর্টে টিকিট পাঠান" : "Escalate to Human Support"}
              </h4>
              {ticketResult ? (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 space-y-1.5 text-emerald-900 dark:text-emerald-200">
                  <div className="flex items-center gap-1.5 font-bold">
                    <CheckCircle2 size={15} />
                    <span>Ticket Logged: {ticketResult.ticket_id}</span>
                  </div>
                  <p>
                    Email: <span className="font-mono">{ticketResult.support_email}</span>
                  </p>
                  <p>
                    Phone: <span className="font-mono">{ticketResult.support_phone}</span>
                  </p>
                </div>
              ) : (
                <form onSubmit={handleEscalate} className="space-y-2.5">
                  <input
                    type="text"
                    required
                    value={escalateSubject}
                    onChange={(e) => setEscalateSubject(e.target.value)}
                    placeholder="Subject *"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 text-gray-900 dark:text-white"
                  />
                  <textarea
                    rows={3}
                    required
                    value={escalateMessage}
                    onChange={(e) => setEscalateMessage(e.target.value)}
                    placeholder="Describe what you need help with..."
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 text-gray-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={escalating}
                    className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold"
                  >
                    {escalating ? "Creating Ticket..." : "Create Support Ticket"}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <>
              {/* Messages */}
              <div className="flex-1 p-3 space-y-2.5 overflow-y-auto max-h-72 text-xs">
                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-2xl leading-relaxed ${
                      m.role === "user"
                        ? "ml-6 bg-indigo-600 text-white"
                        : m.blocked
                        ? "mr-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200"
                        : "mr-4 bg-gray-100 dark:bg-white/5 text-gray-800 dark:text-gray-200"
                    }`}
                  >
                    {m.text}
                  </div>
                ))}
              </div>

              {/* Attachment / Error bar */}
              {(attachment || uploadError) && (
                <div className="px-3 py-1.5 border-t border-gray-100 dark:border-white/5 text-[11px] flex items-center justify-between gap-2">
                  {uploadError ? (
                    <span className="text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <AlertCircle size={12} />
                      {uploadError}
                    </span>
                  ) : (
                    <span className="text-emerald-700 dark:text-emerald-300 truncate">
                      Attached: {attachment?.filename}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setAttachment(null);
                      setUploadError("");
                    }}
                    className="text-gray-400 hover:text-gray-700"
                    aria-label="Clear attachment"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}

              {/* Input bar */}
              <form
                onSubmit={handleSend}
                className="p-2.5 border-t border-gray-200 dark:border-white/10 flex items-center gap-1.5"
              >
                <label
                  title="Attach file (max 5 MB: pdf, txt, md, csv, png, jpg)"
                  className="p-2 rounded-xl text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5 cursor-pointer shrink-0"
                >
                  <Paperclip size={15} />
                  <input
                    type="file"
                    accept=".pdf,.txt,.md,.csv,.png,.jpg,.jpeg"
                    onChange={handleFileChange}
                    className="hidden"
                    aria-label="Attach file up to 5 MB"
                  />
                </label>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={isBn ? "EducationOS সম্পর্কে প্রশ্ন করুন..." : "Ask about EducationOS..."}
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-gray-100 dark:bg-white/5 text-xs text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  aria-label="Send message"
                  className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white shrink-0"
                >
                  <Send size={14} />
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </div>
  );
}
