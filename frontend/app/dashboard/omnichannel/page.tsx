"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Globe,
  Link2,
  Loader2,
  Plus,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { fetchWithTenant } from "@/lib/api-client";
import type { OmnichannelChannelStatus, OmnichannelDraftItem } from "@/lib/recruitment-api";

export default function OmnichannelWorkspacePage() {
  const [channels, setChannels] = useState<OmnichannelChannelStatus[]>([]);
  const [drafts, setDrafts] = useState<OmnichannelDraftItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [title, setTitle] = useState("");
  const [contentType, setContentType] = useState("vacancy_announcement");
  const [bodyEn, setBodyEn] = useState("");
  const [bodyBn, setBodyBn] = useState("");
  const [selectedChannels, setSelectedChannels] = useState<string[]>(["website", "facebook_page"]);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [chRes, drRes] = await Promise.all([
        fetchWithTenant("/api/v1/omnichannel/admin/channels"),
        fetchWithTenant("/api/v1/omnichannel/admin/drafts"),
      ]);
      if (chRes.ok) {
        const cd = await chRes.json();
        setChannels(Array.isArray(cd?.channels) ? cd.channels : []);
      }
      if (drRes.ok) {
        const dd = await drRes.json();
        setDrafts(Array.isArray(dd?.drafts) ? dd.drafts : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleChannel = (ch: string) => {
    setSelectedChannels((prev) =>
      prev.includes(ch) ? prev.filter((item) => item !== ch) : [...prev, ch]
    );
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetchWithTenant("/api/v1/omnichannel/admin/drafts", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          content_type: contentType,
          body_en: bodyEn.trim(),
          body_bn: bodyBn.trim() || null,
          target_channels: selectedChannels.length ? selectedChannels : ["website"],
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.detail || "Could not save draft.");
      setTitle("");
      setBodyEn("");
      setBodyBn("");
      setFeedback({ kind: "ok", text: `Draft "${data.title}" saved with channel previews.` });
      await loadData();
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Failed to save draft." });
    } finally {
      setSaving(false);
    }
  };

  const runDraftAction = async (id: string, action: "submit-approval" | "approve" | "publish") => {
    setFeedback(null);
    const res = await fetchWithTenant(`/api/v1/omnichannel/admin/drafts/${id}/${action}`, {
      method: "POST",
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setFeedback({ kind: "err", text: data?.detail || `Action ${action} failed.` });
      return;
    }
    setFeedback({ kind: "ok", text: `Draft updated (${data.approval_status}).` });
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Omnichannel Content Workspace</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Draft once, review per-channel previews, require human approval, and verify live channel credentials honestly.
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Channel Connection Matrix */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Channel Connection & Capability Matrix</h2>
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="animate-spin" size={15} />
            Checking channel status...
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {channels.map((ch) => (
              <div
                key={ch.channel}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                    <Globe size={15} />
                    {ch.label}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      ch.connected
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {ch.connected ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
                    {ch.status.replace("_", " ")}
                  </span>
                </div>
                <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">{ch.setup_note}</p>
                {!ch.connected && (
                  <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300">
                    <Link2 size={11} />
                    Connect account required
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Draft Composer */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-sm font-bold text-slate-900 dark:text-white">Create Canonical Content Draft</h2>
        <form onSubmit={handleCreateDraft} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Headline / Announcement Title"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <select
              value={contentType}
              onChange={(e) => setContentType(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="vacancy_announcement">Vacancy Announcement</option>
              <option value="admission_update">Admission Update</option>
              <option value="notice">Official Notice</option>
              <option value="event">School Event</option>
            </select>
            <textarea
              required
              rows={3}
              value={bodyEn}
              onChange={(e) => setBodyEn(e.target.value)}
              placeholder="English content body..."
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <textarea
              rows={3}
              value={bodyBn}
              onChange={(e) => setBodyBn(e.target.value)}
              placeholder="Bengali content body (optional)..."
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {["website", "facebook_page", "instagram", "messenger", "whatsapp_business"].map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => toggleChannel(ch)}
                className={`rounded-full px-3 py-1 text-xs font-bold border ${
                  selectedChannels.includes(ch)
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                {ch.replace("_", " ")}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white"
          >
            <Plus size={14} />
            Save Draft & Generate Previews
          </button>
        </form>
      </section>

      {/* Draft Queue */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Drafts & Approval Queue ({drafts.length})</h2>
        {drafts.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            No omnichannel drafts created yet.
          </div>
        ) : (
          <div className="space-y-3">
            {drafts.map((d) => (
              <div
                key={d.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{d.title}</p>
                    <p className="text-xs text-slate-500">
                      Channels: {d.target_channels.join(", ")} · Status:{" "}
                      <span className="font-bold uppercase">{d.approval_status}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {d.approval_status === "draft" && (
                      <button
                        type="button"
                        onClick={() => runDraftAction(d.id, "submit-approval")}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold"
                      >
                        Submit for Approval
                      </button>
                    )}
                    {d.approval_status !== "approved" && d.approval_status !== "published" && (
                      <button
                        type="button"
                        onClick={() => runDraftAction(d.id, "approve")}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <ShieldCheck size={13} />
                        Approve
                      </button>
                    )}
                    {d.approval_status === "approved" && (
                      <button
                        type="button"
                        onClick={() => runDraftAction(d.id, "publish")}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Send size={13} />
                        Publish Approved
                      </button>
                    )}
                  </div>
                </div>

                {Object.keys(d.publish_results || {}).length > 0 && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {Object.entries(d.publish_results).map(([ch, res]) => (
                      <div key={ch} className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-950">
                        <p className="font-bold">
                          {ch}: <span className="uppercase">{res.status}</span>
                        </p>
                        <p className="text-slate-500">{res.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
