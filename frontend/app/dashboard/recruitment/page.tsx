"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { fetchWithTenant } from "@/lib/api-client";
import type { AdminJobApplication, AdminJobPosting } from "@/lib/recruitment-api";

interface OverviewMetrics {
  total_jobs: number;
  published_jobs: number;
  total_applications: number;
  shortlisted_applications: number;
  interview_scheduled_applications: number;
  pending_cv_scans: number;
  upcoming_interviews: number;
}

const TRANSITION_OPTIONS: Record<string, string[]> = {
  submitted: ["received", "screening", "under_review", "rejected", "archived"],
  received: ["screening", "under_review", "shortlisted", "rejected", "archived"],
  screening: ["under_review", "shortlisted", "rejected", "archived"],
  under_review: ["shortlisted", "interview_scheduled", "rejected", "archived"],
  shortlisted: ["interview_scheduled", "offered", "rejected", "archived"],
  interview_scheduled: ["interview_completed", "shortlisted", "rejected", "archived"],
  interview_completed: ["offered", "shortlisted", "rejected", "archived"],
  offered: ["hired", "rejected", "archived"],
  hired: ["archived"],
  rejected: ["under_review", "archived"],
  withdrawn: ["archived"],
  archived: [],
};

export default function RecruitmentDashboardPage() {
  const [tab, setTab] = useState<"applications" | "jobs">("applications");
  const [overview, setOverview] = useState<OverviewMetrics | null>(null);
  const [jobs, setJobs] = useState<AdminJobPosting[]>([]);
  const [applications, setApplications] = useState<AdminJobApplication[]>([]);
  const [selectedApp, setSelectedApp] = useState<AdminJobApplication | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // New Job form
  const [showJobForm, setShowJobForm] = useState(false);
  const [jobTitle, setJobTitle] = useState("");
  const [jobDept, setJobDept] = useState("Academics");
  const [jobType, setJobType] = useState("full_time");
  const [jobLocation, setJobLocation] = useState("");
  const [jobDesc, setJobDesc] = useState("");
  const [jobReq, setJobReq] = useState("");

  // Detail actions
  const [noteText, setNoteText] = useState("");
  const [interviewDate, setInterviewDate] = useState("");
  const [interviewMode, setInterviewMode] = useState("in_person");
  const [interviewLocation, setInterviewLocation] = useState("");
  const [notifyChannel, setNotifyChannel] = useState("EMAIL");
  const [notifySubject, setNotifySubject] = useState("");
  const [notifyBody, setNotifyBody] = useState("");

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set("status", statusFilter);
      if (searchQuery.trim()) qs.set("q", searchQuery.trim());

      const [ovRes, jobsRes, appsRes] = await Promise.all([
        fetchWithTenant("/api/v1/recruitment/admin/overview"),
        fetchWithTenant("/api/v1/recruitment/admin/jobs"),
        fetchWithTenant(`/api/v1/recruitment/admin/applications?${qs.toString()}`),
      ]);
      if (ovRes.ok) setOverview(await ovRes.json());
      if (jobsRes.ok) {
        const jd = await jobsRes.json();
        setJobs(Array.isArray(jd?.jobs) ? jd.jobs : []);
      }
      if (appsRes.ok) {
        const ad = await appsRes.json();
        setApplications(Array.isArray(ad?.applications) ? ad.applications : []);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const loadApplicationDetail = async (id: string) => {
    setBusyAction(`detail:${id}`);
    try {
      const res = await fetchWithTenant(`/api/v1/recruitment/admin/applications/${id}`);
      if (res.ok) {
        setSelectedApp(await res.json());
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction("create_job");
    setFeedback(null);
    try {
      const res = await fetchWithTenant("/api/v1/recruitment/admin/jobs", {
        method: "POST",
        body: JSON.stringify({
          title: jobTitle.trim(),
          department: jobDept.trim(),
          employment_type: jobType,
          location: jobLocation.trim() || null,
          description: jobDesc.trim(),
          required_qualifications: jobReq.trim() || null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.detail || "Could not create vacancy.");
      setShowJobForm(false);
      setJobTitle("");
      setJobDesc("");
      setJobReq("");
      setFeedback({ kind: "ok", text: `Draft vacancy "${data.title}" created.` });
      await loadWorkspace();
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Failed to create vacancy." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleJobAction = async (jobId: string, action: "publish" | "close" | "archive") => {
    setBusyAction(`job:${jobId}`);
    setFeedback(null);
    try {
      const res = await fetchWithTenant(`/api/v1/recruitment/admin/jobs/${jobId}/${action}`, { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.detail || `Failed to ${action} vacancy.`);
      setFeedback({ kind: "ok", text: `Vacancy updated to ${data.status}.` });
      await loadWorkspace();
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Action failed." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleStatusChange = async (appId: string, nextStatus: string) => {
    setBusyAction("status");
    setFeedback(null);
    try {
      const res = await fetchWithTenant(`/api/v1/recruitment/admin/applications/${appId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.detail || "Invalid status transition.");
      setFeedback({ kind: "ok", text: `Application moved to ${nextStatus}.` });
      await Promise.all([loadWorkspace(), loadApplicationDetail(appId)]);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Status update failed." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddNote = async () => {
    if (!selectedApp || noteText.trim().length < 2) return;
    setBusyAction("note");
    try {
      const res = await fetchWithTenant(`/api/v1/recruitment/admin/applications/${selectedApp.id}/notes`, {
        method: "POST",
        body: JSON.stringify({ note: noteText.trim() }),
      });
      if (res.ok) {
        setNoteText("");
        await loadApplicationDetail(selectedApp.id);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleScanStatus = async (docId: string, scanStatus: "clean" | "quarantined") => {
    if (!selectedApp) return;
    setBusyAction(`scan:${docId}`);
    try {
      const res = await fetchWithTenant(
        `/api/v1/recruitment/admin/applications/${selectedApp.id}/documents/${docId}/scan`,
        {
          method: "POST",
          body: JSON.stringify({ scan_status: scanStatus, details: `Marked ${scanStatus} via Recruitment Console` }),
        }
      );
      if (res.ok) {
        setFeedback({ kind: "ok", text: `Document scan status updated to ${scanStatus}.` });
        await Promise.all([loadWorkspace(), loadApplicationDetail(selectedApp.id)]);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadCv = async (docId: string, fileName: string) => {
    if (!selectedApp) return;
    setBusyAction(`dl:${docId}`);
    setFeedback(null);
    try {
      const res = await fetchWithTenant(
        `/api/v1/recruitment/admin/applications/${selectedApp.id}/documents/${docId}/download`
      );
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        throw new Error(d?.detail || "Download blocked.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      await loadApplicationDetail(selectedApp.id);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Download failed." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunScreening = async () => {
    if (!selectedApp) return;
    setBusyAction("screen");
    setFeedback(null);
    try {
      const res = await fetchWithTenant(`/api/v1/recruitment/admin/applications/${selectedApp.id}/screen`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.detail || "Screening failed.");
      setFeedback({
        kind: "ok",
        text:
          data.status === "unavailable"
            ? "Advisory AI screening is currently unavailable (fail-closed — no approved AI policy configured)."
            : `Advisory screening recorded (${data.recommendation_band}).`,
      });
      await loadApplicationDetail(selectedApp.id);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Screening error." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleScheduleInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp || !interviewDate) return;
    setBusyAction("interview");
    try {
      const res = await fetchWithTenant(`/api/v1/recruitment/admin/applications/${selectedApp.id}/interviews`, {
        method: "POST",
        body: JSON.stringify({
          scheduled_at: new Date(interviewDate).toISOString(),
          timezone_name: "Asia/Dhaka",
          mode: interviewMode,
          location_or_link: interviewLocation.trim() || null,
        }),
      });
      if (res.ok) {
        setInterviewDate("");
        setInterviewLocation("");
        setFeedback({ kind: "ok", text: "Interview scheduled." });
        await Promise.all([loadWorkspace(), loadApplicationDetail(selectedApp.id)]);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleNotify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp || notifyBody.trim().length < 5) return;
    setBusyAction("notify");
    setFeedback(null);
    try {
      const res = await fetchWithTenant(`/api/v1/recruitment/admin/applications/${selectedApp.id}/notify`, {
        method: "POST",
        body: JSON.stringify({
          channel: notifyChannel,
          subject: notifySubject.trim() || `Application Update (${selectedApp.public_reference})`,
          body: notifyBody.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.detail || "Notification failed.");
      setNotifyBody("");
      setFeedback({ kind: "ok", text: data?.provider_note || "Queued in outbox." });
      await loadApplicationDetail(selectedApp.id);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Notification failed." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetentionDelete = async () => {
    if (!selectedApp) return;
    if (!window.confirm("Anonymize candidate PII and permanently delete attached CVs under retention policy?")) return;
    setBusyAction("retention");
    try {
      const res = await fetchWithTenant(`/api/v1/recruitment/admin/applications/${selectedApp.id}/retention`, {
        method: "DELETE",
      });
      if (res.ok) {
        setFeedback({ kind: "ok", text: "Candidate PII anonymized and CV files deleted." });
        await Promise.all([loadWorkspace(), loadApplicationDetail(selectedApp.id)]);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportCsv = async () => {
    setBusyAction("export");
    try {
      const res = await fetchWithTenant("/api/v1/recruitment/admin/applications/export");
      if (!res.ok) throw new Error("Export not authorized.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "recruitment-applications.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Export failed." });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Recruitment Workspace</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tenant-isolated vacancy management, quarantined CV review, advisory AI screening, and candidate outbox.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw size={14} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={busyAction === "export"}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download size={14} />
            Audited CSV Export
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("jobs");
              setShowJobForm(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
          >
            <Plus size={14} />
            New Vacancy
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Overview KPI strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Published Vacancies", value: overview?.published_jobs ?? 0, icon: Briefcase },
          { label: "Total Applications", value: overview?.total_applications ?? 0, icon: Users },
          { label: "Shortlisted", value: overview?.shortlisted_applications ?? 0, icon: CheckCircle2 },
          { label: "Pending CV Scans", value: overview?.pending_cv_scans ?? 0, icon: ShieldAlert },
          { label: "Upcoming Interviews", value: overview?.upcoming_interviews ?? 0, icon: Calendar },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{card.label}</span>
              <card.icon size={15} />
            </div>
            <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{card.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800">
        {(["applications", "jobs"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`border-b-2 px-4 py-2.5 text-xs font-bold capitalize transition ${
              tab === t
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
            }`}
          >
            {t === "applications" ? `Applications (${applications.length})` : `Job Postings (${jobs.length})`}
          </button>
        ))}
      </div>

      {tab === "jobs" && (
        <div className="space-y-4">
          {showJobForm && (
            <form
              onSubmit={handleCreateJob}
              className="rounded-2xl border border-blue-200 bg-white p-5 shadow-xs dark:border-slate-700 dark:bg-slate-900 space-y-4"
            >
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Create Draft Vacancy</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Role Title (e.g. Assistant Teacher - English)"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  required
                  value={jobDept}
                  onChange={(e) => setJobDept(e.target.value)}
                  placeholder="Department"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <select
                  value={jobType}
                  onChange={(e) => setJobType(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="full_time">Full-Time</option>
                  <option value="part_time">Part-Time</option>
                  <option value="contract">Contract</option>
                  <option value="internship">Internship</option>
                </select>
                <input
                  value={jobLocation}
                  onChange={(e) => setJobLocation(e.target.value)}
                  placeholder="Campus Location"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <textarea
                  required
                  rows={3}
                  value={jobDesc}
                  onChange={(e) => setJobDesc(e.target.value)}
                  placeholder="Role Description (min 10 chars)"
                  className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <textarea
                  rows={2}
                  value={jobReq}
                  onChange={(e) => setJobReq(e.target.value)}
                  placeholder="Required Qualifications"
                  className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busyAction === "create_job"}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => setShowJobForm(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {jobs.map((j) => (
              <div
                key={j.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{j.title}</p>
                    <p className="text-xs text-slate-500">
                      {j.department} · /careers/{j.slug} · {j.applicant_count} applicant(s)
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {j.status}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {j.status !== "published" && (
                    <button
                      type="button"
                      onClick={() => handleJobAction(j.id, "publish")}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Publish
                    </button>
                  )}
                  {j.status === "published" && (
                    <button
                      type="button"
                      onClick={() => handleJobAction(j.id, "close")}
                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Close
                    </button>
                  )}
                  {j.status !== "archived" && (
                    <button
                      type="button"
                      onClick={() => handleJobAction(j.id, "archive")}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                    >
                      Archive
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "applications" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, email, reference..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">All Status</option>
                {Object.keys(TRANSITION_OPTIONS).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-10 text-xs text-slate-500">
                <Loader2 className="mr-2 animate-spin" size={16} />
                Loading applications...
              </div>
            ) : applications.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                No applications match the current filter.
              </div>
            ) : (
              <div className="space-y-2">
                {applications.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => void loadApplicationDetail(app.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      selectedApp?.id === app.id
                        ? "border-blue-500 bg-blue-50/40 dark:bg-blue-950/20"
                        : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{app.candidate_name}</p>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {app.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {app.job_title || `General CV · ${app.desired_department || "Pool"}`}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">{app.public_reference}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            {!selectedApp ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                Select an application on the left to review CV documents, advisory AI screening, interviews, and audit timeline.
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                  <div>
                    <p className="font-mono text-xs text-slate-400">{selectedApp.public_reference}</p>
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                      {selectedApp.candidate_name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {selectedApp.candidate_email} · {selectedApp.candidate_phone}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Transition application status"
                      value={selectedApp.status}
                      onChange={(e) => handleStatusChange(selectedApp.id, e.target.value)}
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value={selectedApp.status}>{selectedApp.status} (current)</option>
                      {(TRANSITION_OPTIONS[selectedApp.status] || []).map((next) => (
                        <option key={next} value={next}>
                          Move → {next}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleRetentionDelete}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 size={13} />
                      Erase PII
                    </button>
                  </div>
                </div>

                {/* CV Documents & Quarantine */}
                <div className="space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <FileText size={14} />
                    Private CV Documents (Quarantine Protected)
                  </h3>
                  {(selectedApp.documents || []).length === 0 ? (
                    <p className="text-xs text-slate-400">No CV attached.</p>
                  ) : (
                    (selectedApp.documents || []).map((doc) => (
                      <div
                        key={doc.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700"
                      >
                        <div>
                          <p className="font-bold text-slate-800 dark:text-slate-100">{doc.original_filename}</p>
                          <p className="text-[11px] text-slate-500">
                            Scan: <span className="font-bold uppercase">{doc.scan_status}</span> ·{" "}
                            {Math.round(doc.file_size_bytes / 1024)} KB
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {doc.scan_status !== "clean" && (
                            <button
                              type="button"
                              onClick={() => handleScanStatus(doc.id, "clean")}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              <ShieldCheck size={12} />
                              Mark Clean
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!doc.download_allowed}
                            onClick={() => handleDownloadCv(doc.id, doc.original_filename)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-bold disabled:opacity-40"
                          >
                            <Download size={12} />
                            Download
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Advisory AI Screening */}
                <div className="rounded-2xl border border-indigo-200/70 bg-indigo-50/40 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-1.5 text-xs font-bold text-indigo-900 dark:text-indigo-200">
                        <Sparkles size={14} />
                        Advisory AI Screening (Human Decision Only)
                      </h3>
                      <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300">
                        Never auto-rejects or auto-shortlists. Fails closed when tenant AI policy is not configured.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction === "screen"}
                      onClick={handleRunScreening}
                      className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                    >
                      Run Advisory Check
                    </button>
                  </div>
                  {(selectedApp.screening_runs || []).slice(0, 2).map((run) => (
                    <div
                      key={run.id}
                      className="rounded-xl border border-indigo-200 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-900 space-y-1"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>
                          Status: {run.status} · Band: {run.recommendation_band}
                        </span>
                        {run.overall_score !== null && run.overall_score !== undefined && (
                          <span>Score: {run.overall_score}/100</span>
                        )}
                      </div>
                      {run.prompt_injection_detected && (
                        <p className="font-bold text-rose-600">Prompt-injection pattern detected and neutralized.</p>
                      )}
                      {run.limitations && <p className="text-slate-600 dark:text-slate-400">{run.limitations}</p>}
                    </div>
                  ))}
                </div>

                {/* Interview Scheduler */}
                <form onSubmit={handleScheduleInterview} className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Schedule Interview (Asia/Dhaka)</h3>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input
                      type="datetime-local"
                      required
                      value={interviewDate}
                      onChange={(e) => setInterviewDate(e.target.value)}
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <select
                      value={interviewMode}
                      onChange={(e) => setInterviewMode(e.target.value)}
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="in_person">In-Person</option>
                      <option value="video">Video</option>
                      <option value="phone">Phone</option>
                    </select>
                    <input
                      value={interviewLocation}
                      onChange={(e) => setInterviewLocation(e.target.value)}
                      placeholder="Room or Meeting Link"
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <button type="submit" className="rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-bold text-white dark:bg-blue-600">
                    Schedule Interview
                  </button>
                </form>

                {/* Outbox Notification */}
                <form onSubmit={handleNotify} className="space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <Mail size={13} />
                    Queue Candidate Notification (Transactional Outbox)
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <select
                      value={notifyChannel}
                      onChange={(e) => setNotifyChannel(e.target.value)}
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="EMAIL">Email</option>
                      <option value="SMS">SMS</option>
                      <option value="WHATSAPP">WhatsApp (Requires Approved Template)</option>
                    </select>
                    <input
                      value={notifySubject}
                      onChange={(e) => setNotifySubject(e.target.value)}
                      placeholder="Subject"
                      className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={notifyBody}
                    onChange={(e) => setNotifyBody(e.target.value)}
                    placeholder="Write human-approved update for candidate..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button type="submit" className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white">
                    Queue Notification
                  </button>
                </form>

                {/* Reviewer Note & Audit Timeline */}
                <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div className="flex gap-2">
                    <input
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Add internal reviewer note..."
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={handleAddNote}
                      className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white"
                    >
                      Add Note
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Immutable Event Timeline
                    </p>
                    {(selectedApp.events || []).slice(0, 8).map((ev) => (
                      <div key={ev.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-950">
                        <span className="font-bold text-slate-800 dark:text-slate-200">{ev.event_type}</span>
                        {ev.to_status && <span className="ml-1 text-blue-600">→ {ev.to_status}</span>}
                        {ev.note && <p className="mt-0.5 text-slate-600 dark:text-slate-400">{ev.note}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
