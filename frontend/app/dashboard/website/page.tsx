"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Award,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileEdit,
  Globe,
  History,
  Image as ImageIcon,
  Layout,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from "lucide-react";
import { fetchWithTenant, resolveApiUrl } from "@/lib/api-client";
import { resolvePublicMediaUrl } from "@/lib/website-api";
import WebsiteDomainsPanel from "@/components/website-admin/WebsiteDomainsPanel";
import WebsiteAcademicEditors from "@/components/website-admin/WebsiteAcademicEditors";
import WebsiteHomeHeroEditor from "@/components/website-admin/WebsiteHomeHeroEditor";

type TabId =
  | "overview"
  | "homepage"
  | "content"
  | "academics"
  | "events"
  | "notices"
  | "leads"
  | "gallery"
  | "teachers"
  | "domains"
  | "sync";

const LEAD_STATUSES = [
  "NEW",
  "CONTACTED",
  "INTERESTED",
  "APPLICATION_STARTED",
  "DOCUMENTS_PENDING",
  "ADMITTED",
  "CLOSED",
];

const NOTICE_CATEGORIES = ["GENERAL", "ADMISSION", "EXAMINATION", "HOLIDAY", "ACADEMIC", "EVENT"];
const GALLERY_CATEGORIES = [
  "CAMPUS",
  "CLASSROOM",
  "SCHOOL_EVENTS",
  "CULTURAL_ACTIVITIES",
  "ACADEMIC_ACTIVITIES",
  "CELEBRATIONS",
  "VIDEO_GALLERY",
];

export default function UnifiedWebsiteAdminPage() {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [config, setConfig] = useState<any>(null);
  const [revisions, setRevisions] = useState<any[]>([]);
  const [notices, setNotices] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [leadCounts, setLeadCounts] = useState<Record<string, number>>({});
  const [conversionMetrics, setConversionMetrics] = useState<Record<string, any> | null>(null);
  const [notificationEmails, setNotificationEmails] = useState<string[]>([]);
  const [noteEdits, setNoteEdits] = useState<Record<string, string>>({});
  const [albums, setAlbums] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [syncHealth, setSyncHealth] = useState<any>(null);
  const [targetAlbumId, setTargetAlbumId] = useState<string>("");
  const [fees, setFees] = useState<any[]>([]);
  const [examSchedules, setExamSchedules] = useState<any[]>([]);
  const [marksDistributions, setMarksDistributions] = useState<any[]>([]);
  const [schoolEvents, setSchoolEvents] = useState<any[]>([]);
  const [leadership, setLeadership] = useState<any[]>([]);
  const [domainsList, setDomainsList] = useState<any[]>([]);
  const [mediaUsage, setMediaUsage] = useState<any | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  // Content & Theme Editor state
  const [slug, setSlug] = useState("");
  const [themeForm, setThemeForm] = useState<Record<string, any>>({});
  const [brandForm, setBrandForm] = useState<Record<string, any>>({});
  const [homeForm, setHomeForm] = useState<Record<string, any>>({});
  const [aboutForm, setAboutForm] = useState<Record<string, any>>({});
  const [admissionForm, setAdmissionForm] = useState<Record<string, any>>({});
  const [seoForm, setSeoForm] = useState<Record<string, any>>({});
  const [changeSummary, setChangeSummary] = useState("");

  // Quick Notice Form
  const [noticeForm, setNoticeForm] = useState({
    title: "",
    content: "",
    category: "GENERAL",
    is_public: true,
    is_pinned: false,
    attachment_url: "",
  });

  // Quick Album Form
  const [albumForm, setAlbumForm] = useState({
    title: "",
    title_bn: "",
    category: "CAMPUS",
    description: "",
    cover_image_url: "",
    is_public: false,
    student_privacy_cleared: false,
  });

  // Lead filter
  const [leadFilter, setLeadFilter] = useState("ALL");

  const notify = (type: "ok" | "err", text: string) => setBanner({ type, text });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [
        cfgRes,
        revRes,
        notRes,
        leadRes,
        albRes,
        medRes,
        teaRes,
        syncRes,
        feeRes,
        exRes,
        marksRes,
        evRes,
        ldrRes,
        domRes,
        usageRes,
        auditRes,
      ] = await Promise.all([
        fetchWithTenant("/api/v1/website/admin/config"),
        fetchWithTenant("/api/v1/website/admin/revisions"),
        fetchWithTenant("/api/v1/website/admin/notices"),
        fetchWithTenant("/api/v1/website/admin/leads"),
        fetchWithTenant("/api/v1/website/admin/gallery/albums"),
        fetchWithTenant("/api/v1/website/admin/media?include_deleted=true"),
        fetchWithTenant("/api/v1/website/admin/teachers"),
        fetchWithTenant("/api/v1/website/admin/sync-health"),
        fetchWithTenant("/api/v1/website/admin/fees"),
        fetchWithTenant("/api/v1/website/admin/exams"),
        fetchWithTenant("/api/v1/website/admin/marks-distribution"),
        fetchWithTenant("/api/v1/website/admin/events"),
        fetchWithTenant("/api/v1/website/admin/leadership"),
        fetchWithTenant("/api/v1/domains"),
        fetchWithTenant("/api/v1/website/admin/media/usage"),
        fetchWithTenant("/api/v1/website/admin/audit-logs?limit=25"),
      ]);

      if (cfgRes.ok) {
        const d = await cfgRes.json();
        setConfig(d.config);
        setSlug(d.config.slug || "");
        setThemeForm(d.config.theme_config || {});
        setBrandForm(d.config.brand_identity || {});
        setHomeForm(d.config.home_sections || {});
        setAboutForm(d.config.about_sections || {});
        setAdmissionForm(d.config.admission_sections || {});
        setSeoForm(d.config.seo_settings || {});
      }
      if (revRes.ok) setRevisions((await revRes.json()).revisions || []);
      if (notRes.ok) setNotices((await notRes.json()).notices || []);
      if (leadRes.ok) {
        const ld = await leadRes.json();
        setLeads(ld.leads || []);
        setLeadCounts(ld.status_counts || {});
        setConversionMetrics(ld.conversion_metrics || null);
        setNotificationEmails(ld.notification_emails || []);
        const nextNotes: Record<string, string> = {};
        for (const row of ld.leads || []) {
          nextNotes[row.id] = row.follow_up_notes || "";
        }
        setNoteEdits(nextNotes);
      }
      if (albRes.ok) {
        const albList = (await albRes.json()).albums || [];
        setAlbums(albList);
        if (albList.length > 0 && !targetAlbumId) {
          setTargetAlbumId(albList[0].id);
        }
      }
      if (medRes.ok) setAssets((await medRes.json()).assets || []);
      if (teaRes.ok) setTeachers((await teaRes.json()).teachers || []);
      if (syncRes.ok) setSyncHealth(await syncRes.json());
      if (feeRes.ok) setFees((await feeRes.json()).fees || []);
      if (exRes.ok) setExamSchedules((await exRes.json()).schedules || []);
      if (marksRes.ok) setMarksDistributions((await marksRes.json()).distributions || []);
      if (evRes.ok) setSchoolEvents((await evRes.json()).events || []);
      if (ldrRes.ok) setLeadership((await ldrRes.json()).members || []);
      if (domRes.ok) setDomainsList((await domRes.json()).domains || []);
      if (usageRes.ok) setMediaUsage(await usageRes.json());
      if (auditRes.ok) setAuditLogs((await auditRes.json()).logs || []);
    } catch {
      notify("err", "Unable to load website management data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function openSecureDraftPreview() {
    setBusy(true);
    try {
      const res = await fetchWithTenant("/api/v1/website/admin/preview-token", {
        method: "POST",
      });
      const d = await res.json().catch(() => null);
      if (!res.ok || !d?.preview_url) {
        throw new Error(d?.detail || "Unable to issue signed draft preview token.");
      }
      window.open(d.preview_url, "_blank", "noopener,noreferrer");
      notify("ok", "Opened authorized 15-minute draft preview in a new tab.");
    } catch (err: any) {
      notify("err", err?.message || "Draft preview failed.");
    } finally {
      setBusy(false);
    }
  }

  function copyShareUrl(key: string, value: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
      setCopiedUrl(key);
      setTimeout(() => setCopiedUrl(null), 1800);
    }
  }

  async function saveDraft(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetchWithTenant("/api/v1/website/admin/config", {
        method: "PATCH",
        body: JSON.stringify({
          slug: slug.trim() || undefined,
          theme_config: themeForm,
          brand_identity: brandForm,
          home_sections: homeForm,
          about_sections: aboutForm,
          admission_sections: admissionForm,
          seo_settings: seoForm,
          change_summary: changeSummary.trim() || "Updated institutional website content",
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.detail || "Failed to save draft.");
      setChangeSummary("");
      notify("ok", "Draft saved. Publish from Overview to make changes live.");
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  async function runWorkflow(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    try {
      const res = await fetchWithTenant(`/api/v1/website/admin/workflow/${action}`, {
        method: "POST",
        body: JSON.stringify({ change_summary: `Action: ${action}`, ...extra }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.detail || `Workflow ${action} failed.`);
      notify("ok", d?.message || `Workflow '${action}' completed.`);
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Workflow failed.");
    } finally {
      setBusy(false);
    }
  }

  async function createPublicNotice(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetchWithTenant("/api/v1/website/admin/notices", {
        method: "POST",
        body: JSON.stringify({
          ...noticeForm,
          attachment_url: noticeForm.attachment_url.trim() || null,
          is_published: true,
          workflow_status: "PUBLISHED",
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.detail || "Failed to publish notice.");
      setNoticeForm({
        title: "",
        content: "",
        category: "GENERAL",
        is_public: true,
        is_pinned: false,
        attachment_url: "",
      });
      notify("ok", "Notice published to both Education OS and Public Website.");
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Failed to publish notice.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleNoticePublic(n: any) {
    setBusy(true);
    try {
      const res = await fetchWithTenant(`/api/v1/website/admin/notices/${n.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_public: !n.is_public }),
      });
      if (!res.ok) throw new Error("Failed to update notice visibility.");
      notify("ok", "Notice visibility synced.");
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function updateLeadStatus(leadId: string, status: string, followUpNotes?: string) {
    setBusy(true);
    try {
      const res = await fetchWithTenant(`/api/v1/website/admin/leads/${leadId}`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          ...(followUpNotes !== undefined ? { follow_up_notes: followUpNotes } : {}),
        }),
      });
      if (!res.ok) throw new Error("Failed to update admission lead.");
      notify("ok", `Lead updated (${status}).`);
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Lead update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function exportLeadsCsv() {
    setBusy(true);
    try {
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("access_token") || localStorage.getItem("token") || ""
          : "";
      const tenantId = typeof window !== "undefined" ? localStorage.getItem("tenant_id") || "" : "";
      const res = await fetch(
        resolveApiUrl(`/api/v1/website/admin/leads/export?status=${encodeURIComponent(leadFilter)}`),
        {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(tenantId ? { "X-Tenant-ID": tenantId } : {}),
          },
        }
      );
      if (!res.ok) throw new Error("You do not have permission or export failed.");
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `admission-leads-${leadFilter.toLowerCase()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify("ok", "Admission leads exported as CSV.");
    } catch (err: any) {
      notify("err", err?.message || "CSV export failed.");
    } finally {
      setBusy(false);
    }
  }

  async function sendTestLeadNotification() {
    setBusy(true);
    try {
      const res = await fetchWithTenant("/api/v1/website/admin/leads/test-notification", {
        method: "POST",
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.detail || "Notification test failed.");
      const summary = (d?.results || [])
        .map((r: any) => `${r.recipient}: ${r.delivery_status}`)
        .join(" • ");
      notify("ok", `Notification test executed — ${summary}`);
    } catch (err: any) {
      notify("err", err?.message || "Notification test failed.");
    } finally {
      setBusy(false);
    }
  }

  async function setBrandMediaAsset(
    field: "logo_url" | "hero_image_url" | "favicon_url" | "apple_touch_icon_url",
    publicUrl: string
  ) {
    setBusy(true);
    try {
      const nextBrand = { ...brandForm, [field]: publicUrl };
      const res = await fetchWithTenant("/api/v1/website/admin/config", {
        method: "PATCH",
        body: JSON.stringify({
          brand_identity: nextBrand,
          change_summary: `Updated ${field} from Media Library`,
        }),
      });
      if (!res.ok) throw new Error("Failed to save media to brand settings.");
      setBrandForm(nextBrand);
      const labelMap: Record<string, string> = {
        logo_url: "School Logo",
        hero_image_url: "Hero Banner",
        favicon_url: "Favicon",
        apple_touch_icon_url: "Apple Touch Icon",
      };
      notify("ok", `${labelMap[field] || field} updated in draft. Publish from Overview to go live.`);
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function attachAssetToAlbum(asset: any) {
    if (!targetAlbumId || !asset.public_url) return;
    setBusy(true);
    try {
      const res = await fetchWithTenant(`/api/v1/website/admin/gallery/albums/${targetAlbumId}/items`, {
        method: "POST",
        body: JSON.stringify({
          asset_id: asset.id,
          media_type: "IMAGE",
          media_url: asset.public_url,
          caption: asset.file_name,
          student_privacy_cleared: true,
        }),
      });
      if (!res.ok) throw new Error("Failed to attach photo to gallery album.");
      notify("ok", `Added '${asset.file_name}' to selected gallery album.`);
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Attach failed.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleAlbumPublic(album: any) {
    setBusy(true);
    try {
      const res = await fetchWithTenant(`/api/v1/website/admin/gallery/albums/${album.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          student_privacy_cleared: true,
          is_public: !album.is_public,
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.detail || "Failed to update album visibility.");
      notify("ok", `Album '${album.title}' ${!album.is_public ? "published" : "moved to draft"}.`);
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleMediaUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("category", "website_media");
      fd.append("is_public", "true");
      const res = await fetchWithTenant("/api/v1/website/admin/media", {
        method: "POST",
        body: fd,
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.detail || "Upload failed.");
      notify("ok", `Uploaded '${d.file_name}'. Public URL: ${d.public_url}`);
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Upload failed.");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  async function createAlbum(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetchWithTenant("/api/v1/website/admin/gallery/albums", {
        method: "POST",
        body: JSON.stringify({
          ...albumForm,
          workflow_status: albumForm.is_public ? "PUBLISHED" : "DRAFT",
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.detail || "Album creation failed.");
      setAlbumForm({
        title: "",
        title_bn: "",
        category: "CAMPUS",
        description: "",
        cover_image_url: "",
        is_public: false,
        student_privacy_cleared: false,
      });
      notify("ok", "Gallery album saved.");
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Album creation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleTeacherPublic(t: any) {
    setBusy(true);
    try {
      const res = await fetchWithTenant(`/api/v1/website/admin/teachers/${t.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_public_directory: !t.is_public_directory }),
      });
      if (!res.ok) throw new Error("Failed to update teacher directory status.");
      notify("ok", "Teacher directory updated and synced.");
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function reconcileSync() {
    setBusy(true);
    try {
      const res = await fetchWithTenant("/api/v1/website/admin/reconcile", { method: "POST" });
      if (!res.ok) throw new Error("Reconciliation failed.");
      const d = await res.json();
      notify("ok", `Sync reconciled. Cache version v${d.cache_version} (${d.processed} processed).`);
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Reconciliation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function softDeleteAsset(assetId: string) {
    setBusy(true);
    try {
      const res = await fetchWithTenant(`/api/v1/website/admin/media/${assetId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not move asset to trash.");
      notify("ok", "Media asset soft-deleted cleanly (recoverable via Restore).");
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Delete failed.");
    } finally {
      setBusy(false);
    }
  }

  async function restoreAsset(assetId: string) {
    setBusy(true);
    try {
      const res = await fetchWithTenant(`/api/v1/website/admin/media/${assetId}/restore`, { method: "POST" });
      if (!res.ok) throw new Error("Restore failed.");
      notify("ok", "Media asset restored.");
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Restore failed.");
    } finally {
      setBusy(false);
    }
  }

  async function reconcileOrphanMedia() {
    setBusy(true);
    try {
      const res = await fetchWithTenant("/api/v1/website/admin/media/reconcile?dry_run=true", { method: "POST" });
      if (!res.ok) throw new Error("Orphan check failed.");
      const d = await res.json();
      notify(
        "ok",
        `Storage audit: ${d.unreferenced_assets ?? 0} unreferenced media assets flagged (dry run).`
      );
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Orphan check failed.");
    } finally {
      setBusy(false);
    }
  }

  async function invalidateWebsiteCache() {
    setBusy(true);
    try {
      const res = await fetchWithTenant("/api/v1/website/admin/cache/invalidate", { method: "POST" });
      if (!res.ok) throw new Error("Cache flush failed.");
      const d = await res.json();
      notify("ok", `Published site cache invalidated (Cache v${d.cache_version}).`);
      await loadAll();
    } catch (err: any) {
      notify("err", err?.message || "Cache flush failed.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-gray-500 gap-2">
        <Loader2 size={18} className="animate-spin" />
        <span>Loading Institutional Website Workspace...</span>
      </div>
    );
  }

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: "overview", label: "Overview & Publish", icon: <Globe size={14} /> },
    { id: "homepage", label: "Homepage & Hero", icon: <Layout size={14} /> },
    { id: "content", label: "Theme, Content & SEO", icon: <FileEdit size={14} /> },
    { id: "academics", label: "Fees, Exams & Marks", icon: <BookOpen size={14} /> },
    { id: "events", label: "Events & Leadership", icon: <Award size={14} /> },
    { id: "notices", label: "Notices Sync", icon: <Bell size={14} /> },
    { id: "leads", label: `Admission Leads (${leads.length})`, icon: <Users size={14} /> },
    { id: "gallery", label: "Gallery & Media", icon: <ImageIcon size={14} /> },
    { id: "teachers", label: "Teacher Directory", icon: <UserCheck size={14} /> },
    { id: "domains", label: "Website & Domains", icon: <ShieldCheck size={14} /> },
    { id: "sync", label: "Sync & Health", icon: <Activity size={14} /> },
  ];

  const filteredLeads =
    leadFilter === "ALL" ? leads : leads.filter((l) => l.status === leadFilter);
  const primaryCustomDomain =
    domainsList.find((d) => d.domain_type === "custom_domain" && d.is_primary) ||
    domainsList.find((d) => d.domain_type === "custom_domain" && d.status === "active") ||
    domainsList.find((d) => d.domain_type === "custom_domain" && !String(d.domain || "").startsWith("www.") && !String(d.domain || "").startsWith("admin."));
  const platformSubdomain =
    domainsList.find((d) => d.domain_type === "platform_subdomain" && d.subdomain_slug === config?.slug) ||
    domainsList.find((d) => d.domain_type === "platform_subdomain");
  const platformDisplayHost = platformSubdomain?.domain || (config?.slug ? `${config.slug}.educationosbd.com` : "");
  const imageAssets = assets.filter((a) => a.public_url && a.file_type !== "pdf");

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 dark:border-white/10 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <ShieldCheck size={15} />
            <span>Single Source of Truth — Education OS Unified Website CMS</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
            Institutional Website & Admissions CRM
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void openSecureDraftPreview()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100"
          >
            <Eye size={14} />
            <span>Preview Draft</span>
          </button>
          {config?.slug && (
            <Link
              href={`/school/${config.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 text-xs font-semibold hover:bg-gray-50"
            >
              <ExternalLink size={14} />
              <span>Open Public Website (/school/{config.slug})</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setActiveTab("domains")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <Globe size={14} />
            <span>Website & Domains</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold flex items-center justify-between ${
            banner.type === "ok"
              ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20"
              : "bg-red-50 dark:bg-red-500/10 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-500/20"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-gray-200 dark:border-white/10 pb-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              activeTab === tab.id
                ? "bg-gray-900 dark:bg-white text-white dark:text-black"
                : "bg-white dark:bg-white/5 text-gray-600 dark:text-gray-300 border border-white-200 dark:border-white/10 hover:bg-white-50"
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW & WORKFLOW */}
      {activeTab === "overview" && config && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-5">
              <div className="text-xs text-gray-500">Workflow State</div>
              <div className="text-lg font-bold mt-1">{config.workflow_status}</div>
              <div className="text-[11px] text-gray-400 mt-0.5">
                {config.is_published ? "Live Publicly" : "Draft Only"} • Rev #{config.revision_number}
              </div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-5">
              <div className="text-xs text-gray-500">Public Notices</div>
              <div className="text-lg font-bold mt-1">
                {notices.filter((n) => n.is_public && n.is_published).length}
              </div>
              <div className="text-[11px] text-gray-400 mt-0.5">Synced with /dashboard/notices</div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-5">
              <div className="text-xs text-gray-500">Admission Leads</div>
              <div className="text-lg font-bold mt-1">{leads.length}</div>
              <div className="text-[11px] text-emerald-600 mt-0.5">New: {leadCounts.NEW || 0}</div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-5">
              <div className="text-xs text-gray-500">Sync Health</div>
              <div className="text-lg font-bold mt-1 uppercase text-emerald-600">
                {syncHealth?.status || "healthy"}
              </div>
              <div className="text-[11px] text-gray-400 mt-0.5">
                Cache Version v{syncHealth?.cache_version || config.cache_version}
              </div>
            </div>
          </div>

          {/* Shareable URL Panel */}
          <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm flex items-center gap-2">
                <Share2 size={15} className="text-blue-600" />
                <span>Shareable Website URLs</span>
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab("domains")}
                className="text-blue-600 font-semibold hover:underline"
              >
                Manage Custom Domains →
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase text-gray-500 font-bold">
                    Custom Domain ({primaryCustomDomain?.status === "active" ? "Active" : primaryCustomDomain ? "Pending DNS" : "Not Connected"})
                  </div>
                  <div className="font-mono font-semibold truncate">
                    {primaryCustomDomain ? `https://${primaryCustomDomain.domain}` : "Not connected yet"}
                  </div>
                </div>
                {primaryCustomDomain && (
                  <button
                    type="button"
                    onClick={() => copyShareUrl("custom", `https://${primaryCustomDomain.domain}`)}
                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-white/15 font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    {copiedUrl === "custom" ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                    <span>{copiedUrl === "custom" ? "Copied" : "Copy"}</span>
                  </button>
                )}
              </div>
              <div className="p-3.5 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase text-gray-500 font-bold">Platform Subdomain URL</div>
                  <div className="font-mono font-semibold truncate">https://{platformDisplayHost}</div>
                </div>
                <button
                  type="button"
                  onClick={() => copyShareUrl("sub", `https://${platformDisplayHost}`)}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-white/15 font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  {copiedUrl === "sub" ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  <span>{copiedUrl === "sub" ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <div className="p-3.5 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase text-gray-500 font-bold">Direct School Route</div>
                  <div className="font-mono font-semibold truncate">/school/{config.slug}</div>
                </div>
                <button
                  type="button"
                  onClick={() => copyShareUrl("route", `/school/${config.slug}`)}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-white/15 font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  {copiedUrl === "route" ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  <span>{copiedUrl === "route" ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-4">
            <h2 className="font-bold text-sm">Content Lifecycle Controls (DRAFT → REVIEW → APPROVED → PUBLISHED → ARCHIVED)</h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => runWorkflow("submit_review")}
                className="px-4 py-2 rounded-xl border border-gray-200 dark:border-white/15 text-xs font-semibold hover:bg-gray-50"
              >
                Submit for Review
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => runWorkflow("approve")}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold"
              >
                Approve Draft
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => runWorkflow("publish")}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <CheckCircle2 size={14} />
                <span>Publish Live Now</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => runWorkflow("archive")}
                className="px-4 py-2 rounded-xl border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50"
              >
                Unpublish / Archive
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm">
              <History size={15} />
              <span>Revision History & 1-Click Rollback</span>
            </div>
            <div className="divide-y divide-gray-100 dark:divide-white/5 text-xs">
              {revisions.map((r) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <span className="font-mono font-bold">Rev #{r.revision_number}</span>{" "}
                    <span className="px-2 py-0.5 rounded bg-gray-100 dark:bg-white/10 text-[10px]">
                      {r.workflow_status}
                    </span>{" "}
                    <span className="text-gray-600 dark:text-gray-400">{r.change_summary}</span>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runWorkflow("rollback", { rollback_revision_id: r.id })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-white/15 hover:bg-gray-50 font-semibold"
                  >
                    <RotateCcw size={12} />
                    <span>Rollback</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HOMEPAGE & HERO SLIDE EDITOR */}
      {activeTab === "homepage" && (
        <WebsiteHomeHeroEditor
          homeForm={homeForm}
          setHomeForm={setHomeForm}
          assets={assets}
          busy={busy}
          onSaveDraft={saveDraft}
        />
      )}

      {/* TAB 3: THEME, CONTENT & SEO EDITOR */}
      {activeTab === "content" && (
        <form onSubmit={saveDraft} className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-4">
            <h2 className="font-bold text-sm">Theme Palette & Institutional Color Tokens</h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
              {[
                { key: "primary_navy", label: "Deep Navy", fallback: "#0B1F3A" },
                { key: "royal_blue", label: "Royal Blue", fallback: "#1D4ED8" },
                { key: "accent_gold", label: "Golden Accent", fallback: "#D9A441" },
                { key: "surface_ivory", label: "Warm Ivory", fallback: "#FAF7F0" },
                { key: "accent_emerald", label: "Emerald Green", fallback: "#0F6A4B" },
              ].map((c) => (
                <label key={c.key} className="rounded-xl border border-gray-200 dark:border-white/10 p-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">{c.label}</div>
                    <div className="font-mono text-[10px] text-gray-500">{themeForm[c.key] || c.fallback}</div>
                  </div>
                  <input
                    type="color"
                    value={themeForm[c.key] || c.fallback}
                    onChange={(e) => setThemeForm({ ...themeForm, [c.key]: e.target.value })}
                    className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                  />
                </label>
              ))}
            </div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-4">
            <h2 className="font-bold text-sm">School Brand Identity & Contact Settings</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="font-semibold block mb-1">Website Slug</label>
                <input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">School Name (English)</label>
                <input
                  value={brandForm.school_name || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, school_name: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">School Name (Bengali)</label>
                <input
                  value={brandForm.school_name_bn || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, school_name_bn: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Logo Public URL (from Media Library)</label>
                <div className="flex gap-1.5">
                  <input
                    value={brandForm.logo_url || ""}
                    onChange={(e) => setBrandForm({ ...brandForm, logo_url: e.target.value })}
                    placeholder="/api/v1/public/site/media/..."
                    className="flex-1 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                  />
                  {imageAssets.length > 0 && (
                    <select
                      aria-label="Pick logo from Media Library"
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setBrandForm({ ...brandForm, logo_url: e.target.value });
                      }}
                      className="rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-2 py-2 max-w-[110px]"
                    >
                      <option value="">Pick...</option>
                      {imageAssets.map((a) => (
                        <option key={a.id} value={a.public_url}>{a.file_name}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Hero Campus Photo URL</label>
                <div className="flex gap-1.5">
                  <input
                    value={brandForm.hero_image_url || ""}
                    onChange={(e) => setBrandForm({ ...brandForm, hero_image_url: e.target.value })}
                    placeholder="/api/v1/public/site/media/..."
                    className="flex-1 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                  />
                  {imageAssets.length > 0 && (
                    <select
                      aria-label="Pick hero image from Media Library"
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setBrandForm({ ...brandForm, hero_image_url: e.target.value });
                      }}
                      className="rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-2 py-2 max-w-[110px]"
                    >
                      <option value="">Pick...</option>
                      {imageAssets.map((a) => (
                        <option key={a.id} value={a.public_url}>{a.file_name}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Academic Session</label>
                <input
                  value={brandForm.academic_session || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, academic_session: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Admission Classes (EN)</label>
                <input
                  value={brandForm.admission_classes || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, admission_classes: e.target.value })}
                  placeholder="Play Group to Class 5"
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Admission Classes (BN)</label>
                <input
                  value={brandForm.admission_classes_bn || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, admission_classes_bn: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Official Email</label>
                <input
                  type="email"
                  value={brandForm.email || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, email: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Campus Address (EN)</label>
                <input
                  value={brandForm.address || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, address: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Campus Address (BN)</label>
                <input
                  value={brandForm.address_bn || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, address_bn: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Tagline (EN)</label>
                <input
                  value={brandForm.tagline || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, tagline: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Tagline (BN)</label>
                <input
                  value={brandForm.tagline_bn || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, tagline_bn: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Primary Office Phone</label>
                <input
                  value={brandForm.primary_phone || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, primary_phone: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">IT Cell / WhatsApp Number</label>
                <input
                  value={brandForm.whatsapp_phone || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, whatsapp_phone: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Backup Phone</label>
                <input
                  value={brandForm.backup_phone || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, backup_phone: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Office Hours (EN)</label>
                <input
                  value={brandForm.office_hours || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, office_hours: e.target.value })}
                  placeholder="Sun–Thu, 8:00 AM – 2:30 PM"
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Office Hours (BN)</label>
                <input
                  value={brandForm.office_hours_bn || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, office_hours_bn: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Announcement Bar Offer (EN)</label>
                <input
                  value={brandForm.admission_offer_summary || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, admission_offer_summary: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Announcement Bar Offer (BN)</label>
                <input
                  value={brandForm.admission_offer_summary_bn || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, admission_offer_summary_bn: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">YouTube Channel URL</label>
                <input
                  value={brandForm.youtube_url || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, youtube_url: e.target.value })}
                  placeholder="https://youtube.com/@..."
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Google Maps Embed URL (HTTPS)</label>
                <input
                  value={brandForm.map_embed_url || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, map_embed_url: e.target.value })}
                  placeholder="https://www.google.com/maps/embed?..."
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-4 text-xs">
            <h2 className="font-bold text-sm">About, Admission Offer & SEO Metadata</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="font-semibold block mb-1">Mission Statement (English)</label>
                <textarea
                  rows={3}
                  value={aboutForm.mission_en || ""}
                  onChange={(e) => setAboutForm({ ...aboutForm, mission_en: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Mission Statement (Bengali)</label>
                <textarea
                  rows={3}
                  value={aboutForm.mission_bn || ""}
                  onChange={(e) => setAboutForm({ ...aboutForm, mission_bn: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Vision Statement (English)</label>
                <textarea
                  rows={3}
                  value={aboutForm.vision_en || ""}
                  onChange={(e) => setAboutForm({ ...aboutForm, vision_en: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Vision Statement (Bengali)</label>
                <textarea
                  rows={3}
                  value={aboutForm.vision_bn || ""}
                  onChange={(e) => setAboutForm({ ...aboutForm, vision_bn: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Educational Philosophy (EN)</label>
                <textarea
                  rows={2}
                  value={aboutForm.philosophy_en || ""}
                  onChange={(e) => setAboutForm({ ...aboutForm, philosophy_en: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Institutional History & Heritage (EN)</label>
                <textarea
                  rows={2}
                  value={aboutForm.history_en || ""}
                  onChange={(e) => setAboutForm({ ...aboutForm, history_en: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Admission Offer / Discount Notice (EN)</label>
                <textarea
                  rows={2}
                  value={admissionForm.discount_waiver_notice_en || ""}
                  onChange={(e) =>
                    setAdmissionForm({ ...admissionForm, discount_waiver_notice_en: e.target.value })
                  }
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">School Overview (EN)</label>
                <textarea
                  rows={2}
                  value={aboutForm.overview_en || ""}
                  onChange={(e) => setAboutForm({ ...aboutForm, overview_en: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">School Overview (BN)</label>
                <textarea
                  rows={2}
                  value={aboutForm.overview_bn || ""}
                  onChange={(e) => setAboutForm({ ...aboutForm, overview_bn: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">SEO Site Title (English)</label>
                <input
                  value={seoForm.site_title_en || ""}
                  onChange={(e) => setSeoForm({ ...seoForm, site_title_en: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">SEO Site Title (Bengali)</label>
                <input
                  value={seoForm.site_title_bn || ""}
                  onChange={(e) => setSeoForm({ ...seoForm, site_title_bn: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">SEO Meta Description (EN)</label>
                <textarea
                  rows={2}
                  value={seoForm.meta_description_en || ""}
                  onChange={(e) => setSeoForm({ ...seoForm, meta_description_en: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">SEO Meta Description (BN)</label>
                <textarea
                  rows={2}
                  value={seoForm.meta_description_bn || ""}
                  onChange={(e) => setSeoForm({ ...seoForm, meta_description_bn: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">SEO Keywords (comma separated)</label>
                <input
                  value={Array.isArray(seoForm.keywords) ? seoForm.keywords.join(", ") : ""}
                  onChange={(e) =>
                    setSeoForm({
                      ...seoForm,
                      keywords: e.target.value
                        .split(",")
                        .map((k) => k.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Local SEO City</label>
                <input
                  value={seoForm.local_seo_city || ""}
                  onChange={(e) => setSeoForm({ ...seoForm, local_seo_city: e.target.value })}
                  placeholder="Cumilla"
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Facebook Page URL</label>
                <input
                  value={brandForm.facebook_url || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, facebook_url: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Location Map Link / Embed URL</label>
                <input
                  value={brandForm.map_link || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, map_link: e.target.value })}
                  placeholder="https://maps.google.com/..."
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Canonical Domain (SEO)</label>
                <input
                  value={seoForm.canonical_domain || ""}
                  onChange={(e) => setSeoForm({ ...seoForm, canonical_domain: e.target.value })}
                  placeholder="example.com"
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Institution Type</label>
                <select
                  value={brandForm.institution_type || "school"}
                  onChange={(e) => setBrandForm({ ...brandForm, institution_type: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                >
                  <option value="school">School</option>
                  <option value="college">College</option>
                  <option value="university">University</option>
                  <option value="coaching_institute">Coaching Institute</option>
                  <option value="training_institution">Training Institution</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Default Language</label>
                <select
                  value={brandForm.default_language || "en"}
                  onChange={(e) => setBrandForm({ ...brandForm, default_language: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                >
                  <option value="en">English (EN)</option>
                  <option value="bn">বাংলা (BN)</option>
                </select>
              </div>
              <div>
                <label className="font-semibold block mb-1">Favicon Icon URL</label>
                <input
                  value={brandForm.favicon_url || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, favicon_url: e.target.value })}
                  placeholder="/api/v1/public/site/media/... (falls back to logo)"
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Apple Touch Icon URL</label>
                <input
                  value={brandForm.apple_touch_icon_url || ""}
                  onChange={(e) => setBrandForm({ ...brandForm, apple_touch_icon_url: e.target.value })}
                  placeholder="/api/v1/public/site/media/... (180x180+ recommended)"
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">SEO OpenGraph Image URL</label>
                <input
                  value={seoForm.og_image_url || ""}
                  onChange={(e) => setSeoForm({ ...seoForm, og_image_url: e.target.value })}
                  placeholder="/api/v1/public/site/media/..."
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Social Sharing Thumbnail URL</label>
                <input
                  value={seoForm.social_thumbnail_url || ""}
                  onChange={(e) => setSeoForm({ ...seoForm, social_thumbnail_url: e.target.value })}
                  placeholder="1200x630 social card image URL"
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Google Search Console Verification Token</label>
                <input
                  value={seoForm.google_site_verification || ""}
                  onChange={(e) => setSeoForm({ ...seoForm, google_site_verification: e.target.value })}
                  placeholder="google-site-verification content token"
                  className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2 font-mono"
                />
              </div>
              <div className="flex items-center gap-2 pt-5">
                <input
                  id="seo-indexable-toggle"
                  type="checkbox"
                  checked={seoForm.indexable !== false}
                  onChange={(e) => setSeoForm({ ...seoForm, indexable: e.target.checked })}
                  className="rounded border-gray-300"
                />
                <label htmlFor="seo-indexable-toggle" className="font-semibold">
                  Allow Search Engine Indexing (robots index/follow)
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <input
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.target.value)}
                placeholder="Revision note (e.g. Updated admission office hours)"
                className="flex-1 min-w-[240px] rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1.5"
              >
                <Save size={14} />
                <span>Save Draft</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB: FEES, EXAMS & MARKS */}
      {activeTab === "academics" && (
        <WebsiteAcademicEditors
          mode="academics"
          fees={fees}
          examSchedules={examSchedules}
          marksDistributions={marksDistributions}
          events={schoolEvents}
          leadership={leadership}
          busy={busy}
          setBusy={setBusy}
          notify={notify}
          onRefresh={loadAll}
        />
      )}

      {/* TAB: EVENTS & LEADERSHIP */}
      {activeTab === "events" && (
        <WebsiteAcademicEditors
          mode="events_leadership"
          fees={fees}
          examSchedules={examSchedules}
          marksDistributions={marksDistributions}
          events={schoolEvents}
          leadership={leadership}
          busy={busy}
          setBusy={setBusy}
          notify={notify}
          onRefresh={loadAll}
        />
      )}

      {/* TAB: WEBSITE & DOMAINS */}
      {activeTab === "domains" && <WebsiteDomainsPanel websiteSlug={config?.slug} />}

      {/* TAB 3: UNIFIED NOTICE MANAGER */}
      {activeTab === "notices" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={createPublicNotice}
            className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-3 text-xs"
          >
            <h2 className="font-bold text-sm">Publish Unified Notice (Website + Education OS)</h2>
            <input
              required
              placeholder="Notice Title"
              value={noticeForm.title}
              onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
              className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
            />
            <select
              value={noticeForm.category}
              onChange={(e) => setNoticeForm({ ...noticeForm, category: e.target.value })}
              className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
            >
              {NOTICE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <textarea
              required
              rows={4}
              placeholder="Official notice body..."
              value={noticeForm.content}
              onChange={(e) => setNoticeForm({ ...noticeForm, content: e.target.value })}
              className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
            />
            <input
              placeholder="Optional PDF Attachment URL (from Media Library)"
              value={noticeForm.attachment_url}
              onChange={(e) => setNoticeForm({ ...noticeForm, attachment_url: e.target.value })}
              className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
            />
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={noticeForm.is_public}
                  onChange={(e) => setNoticeForm({ ...noticeForm, is_public: e.target.checked })}
                />
                <span>Show on Public Website</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={noticeForm.is_pinned}
                  onChange={(e) => setNoticeForm({ ...noticeForm, is_pinned: e.target.checked })}
                />
                <span>Pin to Top</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Send size={14} />
              <span>Publish Notice</span>
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-3">
            <h2 className="font-bold text-sm">Authoritative Notices ({notices.length})</h2>
            <div className="divide-y divide-gray-100 dark:divide-white/5 text-xs">
              {notices.map((n) => (
                <div key={n.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="font-bold text-gray-900 dark:text-white">{n.title}</div>
                    <div className="text-gray-500 line-clamp-2">{n.content}</div>
                    <div className="flex items-center gap-2 text-[10px]">
                      <span className="px-2 py-0.5 rounded bg-gray-100 dark:bg-white/10">{n.category}</span>
                      <span className={n.is_public ? "text-emerald-600 font-bold" : "text-gray-400"}>
                        {n.is_public ? "Public Website: ON" : "Internal Only"}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => toggleNoticePublic(n)}
                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-white/15 font-semibold shrink-0 hover:bg-gray-50"
                  >
                    {n.is_public ? "Make Internal" : "Publish Publicly"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ADMISSION LEAD CRM */}
      {activeTab === "leads" && (
        <div className="space-y-4">
          {/* Conversion Analytics & Notification Status */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-4">
              <div className="text-[11px] text-gray-500">Total Inquiries</div>
              <div className="text-xl font-bold mt-1">{conversionMetrics?.total ?? leads.length}</div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-4">
              <div className="text-[11px] text-gray-500">Contacted / Progressed</div>
              <div className="text-xl font-bold mt-1 text-blue-600">
                {conversionMetrics?.contacted_or_further ?? 0}{" "}
                <span className="text-xs font-normal text-gray-400">
                  ({conversionMetrics?.contacted_rate_pct ?? 0}%)
                </span>
              </div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-4">
              <div className="text-[11px] text-gray-500">Enrolled / Admitted</div>
              <div className="text-xl font-bold mt-1 text-emerald-600">
                {conversionMetrics?.admitted ?? 0}{" "}
                <span className="text-xs font-normal text-gray-400">
                  ({conversionMetrics?.admitted_rate_pct ?? 0}%)
                </span>
              </div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-4 flex flex-col justify-between gap-2">
              <div className="text-[11px] text-gray-500 flex items-center gap-1">
                <Mail size={12} />
                <span>Admin Alerts ({notificationEmails.length})</span>
              </div>
              <div className="text-[10px] font-mono text-gray-400 truncate">
                {notificationEmails.join(", ") || "No alert emails set"}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={sendTestLeadNotification}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                >
                  Test Email Alert
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={exportLeadsCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-white/15 text-[11px] font-semibold hover:bg-gray-50"
                >
                  <Download size={12} />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {["ALL", ...LEAD_STATUSES].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setLeadFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  leadFilter === st
                    ? "bg-blue-600 text-white"
                    : "bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10"
                }`}
              >
                {st} {st !== "ALL" ? `(${leadCounts[st] || 0})` : `(${leads.length})`}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 dark:bg-white/5 uppercase text-[10px] text-gray-500">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Student / Class</th>
                  <th className="px-4 py-3">Guardian & Phone</th>
                  <th className="px-4 py-3">Status Pipeline</th>
                  <th className="px-4 py-3">Follow-Up Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                      No admission leads in this stage yet.
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3 font-mono font-bold">{l.lead_reference}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{l.student_name}</div>
                        <div className="text-gray-500">{l.intended_class}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{l.guardian_name}</div>
                        <div className="font-mono text-emerald-600">{l.contact_number}</div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Pipeline stage for ${l.lead_reference}`}
                          value={l.status}
                          onChange={(e) => updateLeadStatus(l.id, e.target.value, noteEdits[l.id])}
                          className="rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-2 py-1 text-xs"
                        >
                          {LEAD_STATUSES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 min-w-[240px]">
                        <div className="flex items-center gap-1.5">
                          <input
                            aria-label={`Follow-up notes for ${l.lead_reference}`}
                            value={noteEdits[l.id] ?? ""}
                            onChange={(e) => setNoteEdits({ ...noteEdits, [l.id]: e.target.value })}
                            placeholder={l.inquiry_message || "Add follow-up note..."}
                            className="flex-1 rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-2 py-1 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => updateLeadStatus(l.id, l.status, noteEdits[l.id] ?? "")}
                            className="px-2 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold"
                          >
                            Save
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: GALLERY & MEDIA LIBRARY */}
      {activeTab === "gallery" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-3 text-xs">
              <h2 className="font-bold text-sm">Upload Official Media (Logo, Campus Photos, PDFs)</h2>
              <p className="text-gray-500">
                Magic-byte validated upload stored via Education OS StorageService (PNG, JPG, WEBP, PDF).
              </p>
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer">
                <Upload size={14} />
                <span>Select File to Upload</span>
                <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={handleMediaUpload} className="hidden" />
              </label>

              <div className="pt-3 space-y-2 max-h-72 overflow-y-auto">
                {albums.length > 0 && (
                  <div className="pb-2">
                    <label className="text-[11px] font-semibold text-gray-500 block mb-1">
                      Target Album for Quick Photo Attach
                    </label>
                    <select
                      aria-label="Target gallery album"
                      value={targetAlbumId}
                      onChange={(e) => setTargetAlbumId(e.target.value)}
                      className="w-full rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-2.5 py-1.5 text-xs"
                    >
                      {albums.map((a) => (
                        <option key={a.id} value={a.id}>{a.title}</option>
                      ))}
                    </select>
                  </div>
                )}
                {assets.map((a) => (
                  <div key={a.id} className="p-2.5 rounded-lg border border-gray-100 dark:border-white/10 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold truncate flex items-center gap-1.5">
                          <span>{a.file_name}</span>
                          {a.is_deleted && (
                            <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[9px] font-bold">
                              TRASHED
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-white/10 text-gray-500 text-[9px] uppercase">
                            {a.storage_provider || "local"}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-gray-400 truncate">
                          {a.public_url || "Private"}
                          {a.variants && Object.keys(a.variants).length > 0
                            ? ` • variants: ${Object.keys(a.variants).join(", ")}`
                            : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {a.public_url && !a.is_deleted && (
                          <a
                            href={resolvePublicMediaUrl(a.public_url, config?.slug) || "#"}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 underline"
                          >
                            Open
                          </a>
                        )}
                        {a.is_deleted ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void restoreAsset(a.id)}
                            className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-semibold inline-flex items-center gap-1"
                          >
                            <RotateCcw size={10} /> Restore
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void softDeleteAsset(a.id)}
                            className="px-1.5 py-0.5 rounded border border-red-200 text-red-600 text-[10px] font-semibold inline-flex items-center gap-1"
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                      </div>
                    </div>
                    {a.public_url && !a.is_deleted && a.file_type !== "pdf" && (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setBrandMediaAsset("logo_url", a.public_url)}
                          className="px-2 py-1 rounded bg-gray-100 dark:bg-white/10 text-[10px] font-semibold hover:bg-gray-200"
                        >
                          Set as Logo
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setBrandMediaAsset("favicon_url", a.public_url)}
                          className="px-2 py-1 rounded bg-gray-100 dark:bg-white/10 text-[10px] font-semibold hover:bg-gray-200"
                        >
                          Favicon
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setBrandMediaAsset("apple_touch_icon_url", a.public_url)}
                          className="px-2 py-1 rounded bg-gray-100 dark:bg-white/10 text-[10px] font-semibold hover:bg-gray-200"
                        >
                          Apple Icon
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setBrandMediaAsset("hero_image_url", a.public_url)}
                          className="px-2 py-1 rounded bg-gray-100 dark:bg-white/10 text-[10px] font-semibold hover:bg-gray-200"
                        >
                          Set as Hero Photo
                        </button>
                        {targetAlbumId && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => attachAssetToAlbum(a)}
                            className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-semibold"
                          >
                            + Add to Album
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={createAlbum}
              className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-3 text-xs"
            >
              <h2 className="font-bold text-sm">Create Gallery Album</h2>
              <input
                required
                aria-label="Album title"
                placeholder="Album Title (EN)"
                value={albumForm.title}
                onChange={(e) => setAlbumForm({ ...albumForm, title: e.target.value })}
                className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
              />
              <select
                aria-label="Album category"
                value={albumForm.category}
                onChange={(e) => setAlbumForm({ ...albumForm, category: e.target.value })}
                className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
              >
                {GALLERY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                aria-label="Album cover image URL"
                placeholder="Cover Image URL (from Media Library)"
                value={albumForm.cover_image_url}
                onChange={(e) => setAlbumForm({ ...albumForm, cover_image_url: e.target.value })}
                className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 px-3 py-2"
              />
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={albumForm.student_privacy_cleared}
                  onChange={(e) => setAlbumForm({ ...albumForm, student_privacy_cleared: e.target.checked })}
                />
                <span>Confirmed: Minor/student photo privacy authorization cleared</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={albumForm.is_public}
                  onChange={(e) => setAlbumForm({ ...albumForm, is_public: e.target.checked })}
                />
                <span>Publish album to public website immediately</span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                Create Album
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-3 text-xs">
            <h2 className="font-bold text-sm">Gallery Albums ({albums.length})</h2>
            <div className="space-y-3">
              {albums.map((a) => (
                <div key={a.id} className="p-4 rounded-xl border border-gray-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm">{a.title}</div>
                    <div className="text-gray-500">
                      {a.category} • {a.workflow_status} • {a.items?.length || 0} item(s) •{" "}
                      {a.student_privacy_cleared ? "Privacy Cleared" : "Awaiting Privacy Clearance"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${a.is_public ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-600"}`}>
                      {a.is_public ? "PUBLIC" : "DRAFT"}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => toggleAlbumPublic(a)}
                      className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-white/15 font-semibold hover:bg-gray-50"
                    >
                      {a.is_public ? "Unpublish" : "Approve & Publish"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: PUBLIC TEACHER DIRECTORY */}
      {activeTab === "teachers" && (
        <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-4 text-xs">
          <h2 className="font-bold text-sm">Teacher Directory Publication Approval</h2>
          <p className="text-gray-500">
            Only approved teachers appear on the public website. Phone numbers, emails, and HR details are never exposed.
          </p>
          <div className="divide-y divide-gray-100 dark:divide-white/5">
            {teachers.map((t) => (
              <div key={t.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm">{t.full_name}</div>
                  <div className="text-gray-500">
                    {t.designation || "Educator"} • {t.subjects_taught || "General"}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => toggleTeacherPublic(t)}
                  className={`px-3.5 py-1.5 rounded-xl font-semibold ${
                    t.is_public_directory
                      ? "bg-emerald-600 text-white"
                      : "border border-gray-200 dark:border-white/15"
                  }`}
                >
                  {t.is_public_directory ? "Published Publicly" : "Hidden (Approve to Publish)"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 7: SYNC HEALTH & OUTBOX */}
      {activeTab === "sync" && syncHealth && (
        <div className="space-y-6 text-xs">
          {mediaUsage && (
            <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-sm">Persistent Media & Object Storage</h2>
                  <p className="text-gray-500">
                    Active Provider: <strong className="uppercase">{mediaUsage.provider}</strong> ·{" "}
                    {mediaUsage.r2_configured ? "Cloudflare R2 Ready" : "Local Fallback (configure STORAGE_ENDPOINT_URL on Render for R2)"}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void reconcileOrphanMedia()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-white/15 font-semibold hover:bg-gray-50 dark:hover:bg-white/5"
                >
                  <RefreshCw size={13} />
                  <span>Audit Orphan Media</span>
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="p-3 rounded-xl bg-gray-50 dark:bg-black/30 border border-gray-100 dark:border-white/5">
                  <div className="text-[10px] uppercase text-gray-500">Active Assets</div>
                  <div className="text-base font-bold mt-0.5">{mediaUsage.active_assets ?? 0}</div>
                </div>
                <div className="p-3 rounded-xl bg-gray-50 dark:bg-black/30 border border-gray-100 dark:border-white/5">
                  <div className="text-[10px] uppercase text-gray-500">Active Storage</div>
                  <div className="text-base font-bold mt-0.5">
                    {((mediaUsage.active_bytes ?? 0) / (1024 * 1024)).toFixed(2)} MB
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-gray-50 dark:bg-black/30 border border-gray-100 dark:border-white/5">
                  <div className="text-[10px] uppercase text-gray-500">Trashed Assets</div>
                  <div className="text-base font-bold mt-0.5">{mediaUsage.soft_deleted_assets ?? 0}</div>
                </div>
                <div className="p-3 rounded-xl bg-gray-50 dark:bg-black/30 border border-gray-100 dark:border-white/5">
                  <div className="text-[10px] uppercase text-gray-500">R2 Persistent</div>
                  <div className="text-base font-bold mt-0.5">
                    {mediaUsage.by_provider?.r2?.count ?? 0}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-bold text-sm">Transactional Sync Outbox & Cache Invalidation</h2>
                <p className="text-gray-500">
                  Active Cache Version: <strong>v{syncHealth.cache_version}</strong> • Status:{" "}
                  <strong className="uppercase">{syncHealth.status}</strong>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void invalidateWebsiteCache()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-white/15 font-semibold hover:bg-gray-50 dark:hover:bg-white/5"
                >
                  <RefreshCw size={14} />
                  <span>Flush Public Cache</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={reconcileSync}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                >
                  <RefreshCw size={14} />
                  <span>Reconcile & Invalidate Cache</span>
                </button>
              </div>
            </div>
            <div className="divide-y divide-gray-100 dark:divide-white/5">
              {(syncHealth.recent_events || []).map((ev: any) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <span className="font-mono font-bold">{ev.event_type}</span>{" "}
                    <span className="text-gray-500">({ev.entity_type})</span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                    {ev.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-3">
            <h2 className="font-bold text-sm">Recent Website & Domain Audit Trail</h2>
            {auditLogs.length === 0 ? (
              <p className="text-gray-500">No recent website or domain audit events recorded yet.</p>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-white/5 max-h-72 overflow-y-auto">
                {auditLogs.map((log: any) => (
                  <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-gray-900 dark:text-white">{log.action_type}</span>{" "}
                      <span className="text-gray-500">— {log.target_entity}</span>
                    </div>
                    <span className="text-[11px] text-gray-400">
                      {log.timestamp ? new Date(log.timestamp).toLocaleString() : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
