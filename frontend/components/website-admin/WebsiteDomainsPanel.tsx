"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Info,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Share2,
  ShieldCheck,
  Star,
  Trash2,
} from "lucide-react";
import { fetchWithTenant } from "@/lib/api-client";
import {
  deriveCustomDomainUiStatus,
  type CustomDomainUiStatus,
} from "@/lib/tenant-domain";

export { deriveCustomDomainUiStatus, type CustomDomainUiStatus };

interface DnsInstructionRecord {
  purpose: string;
  record_type: string;
  name: string;
  value: string;
  ttl: number;
}

interface TenantDomainRecord {
  id: string;
  tenant_id: string;
  domain: string;
  subdomain_slug?: string | null;
  domain_type: "platform_subdomain" | "custom_domain";
  is_primary: boolean;
  verification_method: string;
  verification_status: string;
  verification_expires_at?: string | null;
  verified_at?: string | null;
  ssl_status: string;
  status: string;
  last_checked_at?: string | null;
  last_error?: string | null;
  lifecycle_state?: string;
  service_model?: string;
  dns_instructions?: {
    type: string;
    cname_target?: string;
    txt_host?: string;
    txt_value?: string | null;
    summary?: string;
    records?: DnsInstructionRecord[];
  };
}

interface TlsHealthSnapshot {
  domain: string;
  lifecycle_state: string;
  tls?: {
    ssl_status?: string;
    tls_valid?: boolean;
    subject_cn?: string | null;
    issuer?: string | null;
    not_after?: string | null;
    days_remaining?: number | null;
    expiring_soon?: boolean;
    error?: string | null;
  };
}

function statusBadgeTone(st: CustomDomainUiStatus): string {
  switch (st) {
    case "Active":
      return "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30";
    case "SSL Pending":
    case "Pending DNS":
      return "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30";
    case "Verification Required":
    case "Configuration Error":
      return "bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30";
    default:
      return "bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-white/15";
  }
}

export default function WebsiteDomainsPanel({ websiteSlug }: { websiteSlug?: string }) {
  const [domains, setDomains] = useState<TenantDomainRecord[]>([]);
  const [platformBaseDomain, setPlatformBaseDomain] = useState("educationosbd.com");
  const [cnameTarget, setCnameTarget] = useState("cname.educationosbd.com");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [customDomainInput, setCustomDomainInput] = useState("");
  const [includeWww, setIncludeWww] = useState(true);
  const [subdomainSlugInput, setSubdomainSlugInput] = useState(websiteSlug || "");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [tlsHealthById, setTlsHealthById] = useState<Record<string, TlsHealthSnapshot>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadDomains = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWithTenant("/api/v1/domains");
      if (res.ok) {
        const data = await res.json();
        const list: TenantDomainRecord[] = Array.isArray(data?.domains) ? data.domains : [];
        setDomains(list);
        if (data?.platform_base_domain) setPlatformBaseDomain(data.platform_base_domain);
        if (data?.cname_target) setCnameTarget(data.cname_target);
        const sub = list.find((d) => d.domain_type === "platform_subdomain");
        if (sub?.subdomain_slug) setSubdomainSlugInput(sub.subdomain_slug);
      }
    } catch {
      setFeedback({ type: "err", text: "Unable to load Website & Domains configuration." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDomains();
  }, [loadDomains]);

  async function extractError(res: Response, fallback: string): Promise<string> {
    const body = await res.json().catch(() => null);
    if (typeof body?.detail === "string") return body.detail;
    if (Array.isArray(body?.detail)) {
      return body.detail.map((d: { msg?: string }) => d?.msg || "Validation error").join(" • ");
    }
    return fallback;
  }

  function copyValue(key: string, value: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    }
  }

  async function shareWebsite(url: string, label: string) {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: label, url });
        return;
      } catch {
        // User cancelled or share unsupported -> fallback to copy
      }
    }
    copyValue(`share:${url}`, url);
    setFeedback({ type: "ok", text: `Shareable website URL copied: ${url}` });
  }

  async function handleSaveSubdomain(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusyId("subdomain");
    try {
      const res = await fetchWithTenant("/api/v1/domains/subdomain", {
        method: "POST",
        body: JSON.stringify({ slug: subdomainSlugInput.trim().toLowerCase() }),
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: await extractError(res, "Could not update platform subdomain.") });
      } else {
        const d = await res.json();
        setFeedback({ type: "ok", text: d.message || "Platform subdomain activated." });
        await loadDomains();
      }
    } catch {
      setFeedback({ type: "err", text: "Network error while saving platform subdomain." });
    } finally {
      setBusyId(null);
    }
  }

  async function handleConnectCustomDomain(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusyId("connect-custom");
    try {
      const res = await fetchWithTenant("/api/v1/domains/custom", {
        method: "POST",
        body: JSON.stringify({
          domain: customDomainInput.trim().toLowerCase(),
          verification_method: "DNS_TXT",
          include_www: includeWww,
        }),
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: await extractError(res, "Could not connect custom domain.") });
      } else {
        const d = await res.json();
        setCustomDomainInput("");
        setFeedback({ type: "ok", text: d.message || "Custom domain registered. Complete DNS TXT verification." });
        await loadDomains();
      }
    } catch {
      setFeedback({ type: "err", text: "Network error while connecting custom domain." });
    } finally {
      setBusyId(null);
    }
  }

  async function runAction(id: string, action: "verify" | "check-ssl" | "primary" | "release" | "delete") {
    setFeedback(null);
    setBusyId(`${action}:${id}`);
    try {
      const res =
        action === "delete"
          ? await fetchWithTenant(`/api/v1/domains/${id}`, { method: "DELETE" })
          : await fetchWithTenant(`/api/v1/domains/${id}/${action}`, { method: "POST" });
      if (!res.ok) {
        setFeedback({ type: "err", text: await extractError(res, `Failed to ${action} domain.`) });
      } else {
        const data = await res.json().catch(() => ({}));
        setConfirmRemoveId(null);
        if (action === "verify") {
          setFeedback({
            type: data.verified ? "ok" : "err",
            text: data.verified
              ? data.routing_ready
                ? "DNS ownership verified and domain routing is active."
                : "DNS ownership verified! Point CNAME/A record to finish routing."
              : data?.domain?.last_error || "DNS TXT verification record not detected yet.",
          });
        } else if (action === "check-ssl") {
          setFeedback({
            type: data.ssl_status === "active" ? "ok" : "err",
            text:
              data.ssl_status === "active"
                ? "HTTPS / SSL certificate verified active."
                : data?.domain?.last_error || `SSL status: ${data.ssl_status}`,
          });
        } else {
          setFeedback({ type: "ok", text: data.message || "Domain updated." });
        }
        await loadDomains();
      }
    } catch {
      setFeedback({ type: "err", text: "Network error during domain operation." });
    } finally {
      setBusyId(null);
    }
  }

  async function inspectTlsHealth(id: string) {
    setFeedback(null);
    setBusyId(`health:${id}`);
    try {
      const res = await fetchWithTenant(`/api/v1/domains/${id}/health`);
      if (!res.ok) {
        setFeedback({ type: "err", text: await extractError(res, "Unable to inspect live TLS certificate.") });
        return;
      }
      const snap = (await res.json()) as TlsHealthSnapshot;
      setTlsHealthById((prev) => ({ ...prev, [id]: snap }));
      setFeedback({
        type: snap.tls?.tls_valid ? "ok" : "err",
        text: snap.tls?.tls_valid
          ? `TLS active (${snap.tls?.issuer || "CA verified"}, ${snap.tls?.days_remaining ?? "?"}d remaining).`
          : snap.tls?.error || `TLS check: ${snap.tls?.ssl_status || "pending"}`,
      });
    } catch {
      setFeedback({ type: "err", text: "Network error inspecting TLS certificate." });
    } finally {
      setBusyId(null);
    }
  }

  const platformDomains = domains.filter((d) => d.domain_type === "platform_subdomain");
  const customDomains = domains.filter((d) => d.domain_type === "custom_domain");
  const primaryRow = domains.find((d) => d.is_primary) || customDomains.find((d) => d.status === "active") || platformDomains[0];
  const platformRow =
    (websiteSlug ? platformDomains.find((d) => d.subdomain_slug === websiteSlug) : undefined) ||
    platformDomains[0];
  const primaryDisplayHost = primaryRow?.domain || (websiteSlug ? `${websiteSlug}.${platformBaseDomain}` : `your-school.${platformBaseDomain}`);
  const platformDisplayHost = platformRow?.domain || (websiteSlug ? `${websiteSlug}.${platformBaseDomain}` : `your-school.${platformBaseDomain}`);
  const customUiStatus = deriveCustomDomainUiStatus(customDomains);

  return (
    <div className="space-y-6 text-xs">
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border flex items-center gap-2 font-medium ${
            feedback.type === "ok"
              ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
              : "bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/20 text-red-700 dark:text-red-300"
          }`}
        >
          {feedback.type === "ok" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Summary Cards: Primary Website, Platform Website, Custom Domain Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
              Primary Website
            </span>
            <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-[10px] font-bold inline-flex items-center gap-1">
              <Star size={10} /> Canonical
            </span>
          </div>
          <div className="font-mono font-bold text-sm text-gray-900 dark:text-white break-all">
            {primaryDisplayHost}
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => copyValue("primary-url", `https://${primaryDisplayHost}`)}
              className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-white/15 hover:bg-gray-50 dark:hover:bg-white/5 font-semibold inline-flex items-center gap-1"
            >
              {copiedKey === "primary-url" ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
              <span>{copiedKey === "primary-url" ? "Copied" : "Copy Website URL"}</span>
            </button>
            <button
              type="button"
              onClick={() => void shareWebsite(`https://${primaryDisplayHost}`, "Official School Website")}
              className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-white/15 hover:bg-gray-50 dark:hover:bg-white/5 font-semibold inline-flex items-center gap-1"
            >
              <Share2 size={12} />
              <span>Share Website</span>
            </button>
            <a
              href={`https://${primaryDisplayHost}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-black font-semibold inline-flex items-center gap-1"
            >
              <ExternalLink size={12} />
              <span>Open</span>
            </a>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
              Platform Website (Permanent)
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
              Always Active
            </span>
          </div>
          <div className="font-mono font-bold text-sm text-gray-900 dark:text-white break-all">
            {platformDisplayHost}
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => copyValue("platform-url", `https://${platformDisplayHost}`)}
              className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-white/15 hover:bg-gray-50 dark:hover:bg-white/5 font-semibold inline-flex items-center gap-1"
            >
              {copiedKey === "platform-url" ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
              <span>{copiedKey === "platform-url" ? "Copied" : "Copy Website URL"}</span>
            </button>
            <button
              type="button"
              onClick={() => void shareWebsite(`https://${platformDisplayHost}`, "Platform School Website")}
              className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-white/15 hover:bg-gray-50 dark:hover:bg-white/5 font-semibold inline-flex items-center gap-1"
            >
              <Share2 size={12} />
              <span>Share Website</span>
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
              Custom Domain Status
            </span>
            <Lock size={14} className="text-gray-400" />
          </div>
          <div>
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${statusBadgeTone(customUiStatus)}`}>
              {customUiStatus}
            </span>
          </div>
          <p className="text-[11px] text-gray-500 leading-relaxed">
            Your permanent <span className="font-mono">*.{platformBaseDomain}</span> subdomain stays active even when a custom domain is primary or disconnected.
          </p>
        </div>
      </div>

      {/* Important DNS Limitation Callout */}
      <div className="rounded-2xl bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 p-4 flex items-start gap-3 text-blue-900 dark:text-blue-200">
        <Info size={16} className="shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
        <div className="space-y-1 text-[11px] leading-relaxed">
          <div className="font-bold">DNS & Redirect Limitation Notice</div>
          <p>
            An unregistered domain or a hostname whose DNS does not point to the Education OS application cannot be routed or redirected by application middleware. Complete domain registration at your registrar, add the DNS TXT & CNAME records below, and verify ownership before setting it as primary.
          </p>
        </div>
      </div>

      {/* Platform Subdomain & Connect Custom Domain Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveSubdomain}
          className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-4"
        >
          <div>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Globe size={15} className="text-blue-600" />
              <span>Permanent Platform Subdomain</span>
            </h3>
            <p className="text-gray-500 mt-1">
              Managed HTTPS under <span className="font-mono">*.{platformBaseDomain}</span>. Cannot be deleted; update its slug anytime.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1 flex items-center rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/40 overflow-hidden">
              <input
                type="text"
                required
                minLength={3}
                maxLength={48}
                value={subdomainSlugInput}
                onChange={(e) => setSubdomainSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                placeholder="school-slug"
                className="flex-1 px-3 py-2 bg-transparent outline-none font-mono"
              />
              <span className="px-3 py-2 bg-gray-100 dark:bg-white/5 border-l border-gray-200 dark:border-white/10 font-mono text-gray-500">
                .{platformBaseDomain}
              </span>
            </div>
            <button
              type="submit"
              disabled={busyId === "subdomain" || !subdomainSlugInput.trim()}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50"
            >
              {busyId === "subdomain" ? "Saving..." : "Save Subdomain"}
            </button>
          </div>
        </form>

        <form
          onSubmit={handleConnectCustomDomain}
          className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-4"
        >
          <div>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <ShieldCheck size={15} className="text-emerald-600" />
              <span>Connect Custom Domain</span>
            </h3>
            <p className="text-gray-500 mt-1">
              Connect your own school domain (e.g. <span className="font-mono">yourschool.edu.bd</span>). DNS ownership verification is mandatory before activation.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              value={customDomainInput}
              onChange={(e) => setCustomDomainInput(e.target.value)}
              placeholder="yourschool.com"
              className="flex-1 px-3 py-2 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/40 outline-none font-mono"
            />
            <button
              type="submit"
              disabled={busyId === "connect-custom" || !customDomainInput.trim()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {busyId === "connect-custom" ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              <span>Connect Custom Domain</span>
            </button>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-gray-600 dark:text-gray-400">
            <input
              type="checkbox"
              checked={includeWww}
              onChange={(e) => setIncludeWww(e.target.checked)}
            />
            <span>Also register <span className="font-mono">www.</span> alias for verified canonical redirect</span>
          </label>
        </form>
      </div>

      {/* Domain List & Verification Controls */}
      <div className="rounded-2xl bg-white dark:bg-[#0f0f11] border border-gray-200 dark:border-white/10 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">
            Configured Website Hostnames ({domains.length})
          </h3>
          <button
            type="button"
            onClick={() => void loadDomains()}
            disabled={loading}
            className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-white/15 font-semibold inline-flex items-center gap-1.5 hover:bg-gray-50 dark:hover:bg-white/5"
          >
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        </div>

        {loading && domains.length === 0 ? (
          <div className="py-8 text-center text-gray-500">Loading domain records...</div>
        ) : domains.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-gray-200 dark:border-white/10 text-center text-gray-500">
            No domains registered yet. Save your platform subdomain above to activate your school hostname.
          </div>
        ) : (
          <div className="space-y-4">
            {domains.map((dom) => {
              const isVerified = dom.verification_status === "verified";
              const isActive = dom.status === "active";
              const isSslActive = dom.ssl_status === "active";
              const uiState: CustomDomainUiStatus =
                dom.domain_type === "platform_subdomain"
                  ? "Active"
                  : deriveCustomDomainUiStatus([dom]);

              return (
                <div
                  key={dom.id}
                  className="p-4 sm:p-5 rounded-2xl border border-gray-200 dark:border-white/10 bg-gray-50/70 dark:bg-black/30 space-y-4"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-sm text-gray-900 dark:text-white">
                          {dom.domain}
                        </span>
                        {dom.is_primary && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-[10px] font-bold inline-flex items-center gap-1">
                            <Star size={10} /> Primary Domain
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeTone(uiState)}`}>
                          {uiState}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold inline-flex items-center gap-1 ${
                            isSslActive
                              ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          <Lock size={10} /> SSL: {dom.ssl_status.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500">
                        {dom.domain_type === "platform_subdomain"
                          ? "Permanent Education OS Subdomain (always active)"
                          : `Custom Domain (${dom.verification_method})`}
                        {dom.lifecycle_state ? ` • Lifecycle: ${dom.lifecycle_state}` : ""}
                        {dom.service_model ? ` • Mode: ${dom.service_model.toUpperCase()}` : ""}
                        {dom.is_primary && dom.domain_type === "custom_domain"
                          ? " • Verified www/apex aliases redirect here canonically."
                          : ""}
                      </p>
                      {tlsHealthById[dom.id]?.tls && (
                        <div className="mt-1.5 inline-flex flex-wrap items-center gap-2 px-2.5 py-1 rounded-lg bg-white dark:bg-black/40 border border-gray-200 dark:border-white/10 text-[10px]">
                          <span className={tlsHealthById[dom.id].tls?.tls_valid ? "text-emerald-600 font-bold" : "text-amber-600 font-bold"}>
                            TLS {tlsHealthById[dom.id].tls?.tls_valid ? "VALID" : (tlsHealthById[dom.id].tls?.ssl_status || "PENDING").toUpperCase()}
                          </span>
                          {tlsHealthById[dom.id].tls?.issuer && (
                            <span className="text-gray-500">Issuer: {tlsHealthById[dom.id].tls?.issuer}</span>
                          )}
                          {typeof tlsHealthById[dom.id].tls?.days_remaining === "number" && (
                            <span className={tlsHealthById[dom.id].tls?.expiring_soon ? "text-red-600 font-bold" : "text-gray-600 dark:text-gray-300"}>
                              {tlsHealthById[dom.id].tls?.days_remaining}d remaining
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyValue(`copy:${dom.id}`, `https://${dom.domain}`)}
                        className="px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-white/15 font-semibold inline-flex items-center gap-1 hover:bg-white dark:hover:bg-white/5"
                      >
                        {copiedKey === `copy:${dom.id}` ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                        <span>{copiedKey === `copy:${dom.id}` ? "Copied" : "Copy URL"}</span>
                      </button>

                      {dom.domain_type === "custom_domain" && (
                        <>
                          <button
                            type="button"
                            onClick={() => void runAction(dom.id, "verify")}
                            disabled={busyId !== null}
                            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                          >
                            {busyId === `verify:${dom.id}` ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                            <span>Verify DNS</span>
                          </button>

                          {isVerified && (
                            <button
                              type="button"
                              onClick={() => void runAction(dom.id, "check-ssl")}
                              disabled={busyId !== null}
                              className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-white/15 font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                            >
                              <Lock size={12} />
                              <span>Check SSL</span>
                            </button>
                          )}
                        </>
                      )}

                      {isActive && !dom.is_primary && (
                        <button
                          type="button"
                          onClick={() => void runAction(dom.id, "primary")}
                          disabled={busyId !== null}
                          className="px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-500/30 text-blue-600 dark:text-blue-400 font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Star size={12} />
                          <span>Set Primary Domain</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void inspectTlsHealth(dom.id)}
                        disabled={busyId !== null}
                        className="px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-white/15 font-semibold inline-flex items-center gap-1 hover:bg-white dark:hover:bg-white/5 disabled:opacity-50"
                      >
                        <ShieldCheck size={12} />
                        <span>{busyId === `health:${dom.id}` ? "Checking..." : "TLS Health"}</span>
                      </button>

                      {dom.domain_type === "custom_domain" && (
                        confirmRemoveId === dom.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void runAction(dom.id, "release")}
                              disabled={busyId !== null}
                              className="px-2.5 py-1.5 rounded-xl bg-amber-600 text-white font-semibold"
                            >
                              Release Safely
                            </button>
                            <button
                              type="button"
                              onClick={() => void runAction(dom.id, "delete")}
                              disabled={busyId !== null}
                              className="px-2.5 py-1.5 rounded-xl bg-red-600 text-white font-semibold"
                            >
                              Confirm Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="px-2 py-1.5 rounded-xl border border-gray-200 text-gray-600"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(dom.id)}
                            disabled={busyId !== null}
                            className="px-2.5 py-1.5 rounded-xl border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 inline-flex items-center gap-1"
                          >
                            <Trash2 size={12} />
                            <span>Remove Domain</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {dom.last_error && (
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-amber-800 dark:text-amber-200 text-[11px] flex items-center gap-2">
                      <Clock size={13} className="shrink-0" />
                      <span>{dom.last_error}</span>
                    </div>
                  )}

                  {dom.domain_type === "custom_domain" &&
                    dom.dns_instructions?.records &&
                    dom.dns_instructions.records.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-gray-200 dark:border-white/10">
                        <p className="text-[11px] font-semibold text-gray-700 dark:text-gray-300">
                          DNS Configuration (CNAME target: <span className="font-mono">{cnameTarget}</span>) — Verification tokens are masked on screen for security.
                        </p>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-[11px] border-collapse">
                            <thead>
                              <tr className="text-gray-500 border-b border-gray-200 dark:border-white/10">
                                <th className="py-1.5 pr-3">Type</th>
                                <th className="py-1.5 pr-3">Host / Name</th>
                                <th className="py-1.5 pr-3">Value / Target</th>
                                <th className="py-1.5 text-right">Copy</th>
                              </tr>
                            </thead>
                            <tbody>
                              {dom.dns_instructions.records.map((rec, idx) => {
                                const cKey = `${dom.id}:${idx}`;
                                const isSecretTxt = rec.record_type === "TXT";
                                const displayVal = isSecretTxt
                                  ? `${rec.value.slice(0, 12)}••••••••••••`
                                  : rec.value;
                                return (
                                  <tr key={cKey} className="border-b border-gray-100 dark:border-white/5 last:border-b-0">
                                    <td className="py-2 pr-3 font-mono font-bold">{rec.record_type}</td>
                                    <td className="py-2 pr-3 font-mono text-gray-700 dark:text-gray-300">{rec.name}</td>
                                    <td className="py-2 pr-3 font-mono text-gray-900 dark:text-white">{displayVal}</td>
                                    <td className="py-2 text-right">
                                      <button
                                        type="button"
                                        onClick={() => copyValue(cKey, rec.value)}
                                        className="px-2 py-1 rounded-lg border border-gray-200 dark:border-white/10 hover:bg-white dark:hover:bg-white/5 inline-flex items-center gap-1"
                                      >
                                        {copiedKey === cKey ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                                        <span>{copiedKey === cKey ? "Copied" : isSecretTxt ? "Copy Token" : "Copy"}</span>
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
