// frontend/lib/tenant-domain.ts
import { resolveApiUrl } from "./api-client.ts";

export const PLATFORM_CONTROL_HOSTS = new Set([
  "educationosbd.com",
  "www.educationosbd.com",
  "api.educationosbd.com",
  "admin.educationosbd.com",
  "app.educationosbd.com",
  "localhost",
  "127.0.0.1",
]);

export const RESERVED_SUBDOMAINS = new Set([
  "www", "api", "app", "admin", "mail", "smtp", "imap", "pop", "mx",
  "security", "billing", "noreply", "offers", "support", "docs", "help",
  "status", "cdn", "assets", "static", "login", "portal", "dashboard",
  "platform", "oauth", "auth", "webhook", "webhooks", "cname", "ns1", "ns2",
  "verify", "activate", "onboard", "educationos",
]);

export interface ResolvedDomainMetadata {
  found: boolean;
  is_platform_host: boolean;
  hostname: string;
  tenant_id?: string | null;
  domain_id?: string | null;
  domain_type?: "platform_subdomain" | "custom_domain" | string | null;
  is_primary?: boolean;
  should_redirect?: boolean;
  canonical_hostname?: string | null;
  canonical_url?: string | null;
  ssl_status?: string | null;
  school_name?: string | null;
  school_code?: string | null;
  tagline?: string | null;
  eiin_or_code?: string | null;
  address?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
  academic_year?: string | null;
  logo_url?: string | null;
  website_slug?: string | null;
  website_published?: boolean;
}

export function normalizeRequestHostname(rawHost: string | null | undefined): string {
  if (!rawHost) return "";
  let first = rawHost.split(",")[0].trim().toLowerCase();
  if (first.startsWith("http://") || first.startsWith("https://")) {
    try {
      first = new URL(first).host.toLowerCase();
    } catch {
      return "";
    }
  }
  if (first.startsWith("[")) {
    const end = first.indexOf("]");
    if (end !== -1) first = first.slice(1, end);
  } else if (first.includes(":")) {
    first = first.split(":", 1)[0];
  }
  return first.replace(/\.+$/, "");
}

export function isPlatformControlHost(hostname: string): boolean {
  const clean = normalizeRequestHostname(hostname);
  if (!clean) return true;
  if (PLATFORM_CONTROL_HOSTS.has(clean)) return true;
  if (clean.endsWith(".vercel.app")) return true;
  return false;
}

export function extractPlatformSubdomainSlug(hostname: string): string | null {
  const clean = normalizeRequestHostname(hostname);
  const suffix = ".educationosbd.com";
  if (!clean.endsWith(suffix)) return null;
  const sub = clean.slice(0, -suffix.length);
  if (!sub || sub.includes(".") || RESERVED_SUBDOMAINS.has(sub)) return null;
  return sub;
}

export function buildDomainCacheKey(hostname: string, suffix: string = "public"): string {
  const clean = normalizeRequestHostname(hostname) || "unknown";
  return `EducationOS_domain_${clean}_${suffix}`;
}

export function isValidCanonicalRedirectTarget(
  currentHostname: string,
  canonicalHostname?: string | null
): canonicalHostname is string {
  if (!canonicalHostname) return false;
  const target = normalizeRequestHostname(canonicalHostname);
  const current = normalizeRequestHostname(currentHostname);
  if (!target || target === current) return false;
  if (/[\s/\\@]/.test(target)) return false;
  return /^[a-z0-9.-]+\.[a-z]{2,63}$/.test(target);
}

export const PUBLIC_SCHOOL_PATHS = new Set<string>([
  "/",
  "/about",
  "/mission-vision",
  "/principal-message",
  "/administration",
  "/academics",
  "/programs",
  "/fee-structure",
  "/class-routine",
  "/exam-schedule",
  "/marks-distribution",
  "/events",
  "/parent-portal",
  "/admissions",
  "/admissions/apply",
  "/notices",
  "/gallery",
  "/teachers",
  "/contact",
  "/privacy",
  "/terms",
  "/opengraph-image",
]);

export interface DomainStatusInput {
  domain: string;
  verification_status: string;
  ssl_status: string;
  status: string;
  last_checked_at?: string | null;
  last_error?: string | null;
}

export type CustomDomainUiStatus =
  | "Not Connected"
  | "Pending DNS"
  | "Verification Required"
  | "SSL Pending"
  | "Active"
  | "Configuration Error";

export function deriveCustomDomainUiStatus(customDomains: DomainStatusInput[]): CustomDomainUiStatus {
  const nonWww =
    customDomains.find((d) => !d.domain.startsWith("www.") && !d.domain.startsWith("admin.")) ||
    customDomains[0];
  if (!nonWww) return "Not Connected";
  if (
    nonWww.verification_status === "expired" ||
    nonWww.status === "failed" ||
    nonWww.ssl_status === "failed" ||
    (nonWww.verification_status === "failed" && Boolean(nonWww.last_error))
  ) {
    return "Configuration Error";
  }
  if (nonWww.verification_status === "failed") {
    return "Verification Required";
  }
  if (nonWww.verification_status === "pending") {
    return nonWww.last_checked_at ? "Pending DNS" : "Verification Required";
  }
  if (nonWww.verification_status === "verified" && nonWww.status !== "active") {
    return "Pending DNS";
  }
  if (nonWww.status === "active" && nonWww.ssl_status !== "active") {
    return "SSL Pending";
  }
  if (nonWww.status === "active" && nonWww.ssl_status === "active") {
    return "Active";
  }
  return "Verification Required";
}

export interface DomainRoutingDecision {
  action: "redirect" | "rewrite_site" | "rewrite_portal" | "redirect_admin_login" | "next";
  statusCode?: number;
  targetUrl?: string;
  rewritePath?: string;
  canonicalHost: string;
  preventIndexing: boolean;
}

/**
 * Computes deterministic, safe multi-tenant domain routing & canonical SEO decisions:
 * - Redirects verified custom-domain aliases (e.g. www.<domain> -> <primary_domain>) with 308.
 * - Keeps permanent platform subdomains (*.educationosbd.com) independently accessible even
 *   when a custom domain is set as primary, while preventing duplicate SEO indexing via
 *   canonicalHost + preventIndexing (Link canonical + X-Robots-Tag: noindex, follow).
 * - Never redirects to unverified or invalid hostnames.
 */
export function evaluateDomainRoutingDecision(
  hostname: string,
  pathname: string,
  search: string,
  resolved: ResolvedDomainMetadata,
  hasPreviewToken: boolean = false
): DomainRoutingDecision {
  const cleanHost = normalizeRequestHostname(hostname);
  const canonicalCandidate = resolved.canonical_hostname
    ? normalizeRequestHostname(resolved.canonical_hostname)
    : cleanHost;
  const isPlatformSubdomain = resolved.domain_type === "platform_subdomain";
  const hasSeparatePrimary =
    Boolean(canonicalCandidate) &&
    canonicalCandidate !== cleanHost &&
    isValidCanonicalRedirectTarget(cleanHost, canonicalCandidate);
  const effectiveCanonical = hasSeparatePrimary ? canonicalCandidate : cleanHost;
  const preventIndexing = Boolean(
    (isPlatformSubdomain && hasSeparatePrimary) || cleanHost.startsWith("admin.")
  );

  // Dedicated tenant admin entry hostname (admin.<domain>) routes to tenant staff login rather than apex site
  if (cleanHost.startsWith("admin.")) {
    if (pathname === "/" || pathname === "/portal") {
      return {
        action: "redirect_admin_login",
        statusCode: 307,
        canonicalHost: effectiveCanonical,
        preventIndexing: true,
      };
    }
    return {
      action: "next",
      canonicalHost: effectiveCanonical,
      preventIndexing: true,
    };
  }

  // Canonical 308 redirect for custom-domain aliases (e.g. www -> apex or apex -> www)
  if (
    !isPlatformSubdomain &&
    resolved.should_redirect &&
    isValidCanonicalRedirectTarget(cleanHost, canonicalCandidate)
  ) {
    return {
      action: "redirect",
      statusCode: 308,
      targetUrl: `https://${canonicalCandidate}${pathname}${search}`,
      canonicalHost: canonicalCandidate,
      preventIndexing: false,
    };
  }

  if (
    resolved.website_slug &&
    resolved.website_published &&
    pathname === "/favicon.ico"
  ) {
    return {
      action: "rewrite_site",
      rewritePath: `/school/${resolved.website_slug}/favicon.ico`,
      canonicalHost: effectiveCanonical,
      preventIndexing,
    };
  }

  if (
    resolved.website_slug &&
    resolved.website_published &&
    (pathname === "/sitemap.xml" || pathname === "/robots.txt" || pathname === "/manifest.json")
  ) {
    return {
      action: "rewrite_site",
      rewritePath: `/school/${resolved.website_slug}${pathname}`,
      canonicalHost: effectiveCanonical,
      preventIndexing,
    };
  }

  if (
    resolved.website_slug &&
    (resolved.website_published || hasPreviewToken) &&
    PUBLIC_SCHOOL_PATHS.has(pathname)
  ) {
    const rewritePath =
      pathname === "/"
        ? `/school/${resolved.website_slug}`
        : `/school/${resolved.website_slug}${pathname}`;
    return {
      action: "rewrite_site",
      rewritePath,
      canonicalHost: effectiveCanonical,
      preventIndexing,
    };
  }

  if (pathname === "/") {
    return {
      action: "rewrite_portal",
      rewritePath: "/portal",
      canonicalHost: effectiveCanonical,
      preventIndexing,
    };
  }

  return {
    action: "next",
    canonicalHost: effectiveCanonical,
    preventIndexing,
  };
}

const DOMAIN_CACHE_TTL_MS = 60_000;
const DOMAIN_STALE_FALLBACK_MS = 30 * 60_000;
const DOMAIN_CACHE_MAX_ENTRIES = 500;

interface CachedDomainEntry {
  data: ResolvedDomainMetadata;
  fetchedAt: number;
}

const positiveDomainCache = new Map<string, CachedDomainEntry>();

export function clearDomainResolveCache(): void {
  positiveDomainCache.clear();
}

function writePositiveDomainCache(hostname: string, data: ResolvedDomainMetadata): void {
  if (!data?.found) return;
  if (positiveDomainCache.size >= DOMAIN_CACHE_MAX_ENTRIES) {
    const oldestKey = positiveDomainCache.keys().next().value;
    if (oldestKey) positiveDomainCache.delete(oldestKey);
  }
  positiveDomainCache.set(hostname, { data, fetchedAt: Date.now() });
}

export async function resolvePublicDomain(
  hostname: string,
  timeoutMs: number = 6000
): Promise<{ ok: boolean; status: number; data: ResolvedDomainMetadata | null }> {
  const cleanHost = normalizeRequestHostname(hostname);
  if (!cleanHost) {
    return { ok: false, status: 400, data: null };
  }

  const cached = positiveDomainCache.get(cleanHost);
  const now = Date.now();
  if (cached && now - cached.fetchedAt < DOMAIN_CACHE_TTL_MS) {
    return { ok: true, status: 200, data: cached.data };
  }

  const attemptFetch = async (): Promise<{ ok: boolean; status: number; data: ResolvedDomainMetadata | null }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(
        resolveApiUrl(`/api/v1/domains/resolve?hostname=${encodeURIComponent(cleanHost)}`),
        {
          method: "GET",
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        }
      );
      if (res.status === 404) {
        // Never serve stale positive cache for an explicitly unverified/removed domain.
        positiveDomainCache.delete(cleanHost);
        return { ok: false, status: 404, data: null };
      }
      if (!res.ok) {
        return { ok: false, status: res.status, data: null };
      }
      const data = (await res.json()) as ResolvedDomainMetadata;
      if (data?.found) {
        writePositiveDomainCache(cleanHost, data);
        return { ok: true, status: res.status, data };
      }
      positiveDomainCache.delete(cleanHost);
      return { ok: false, status: 404, data };
    } catch {
      return { ok: false, status: 503, data: null };
    } finally {
      clearTimeout(timer);
    }
  };

  let result = await attemptFetch();
  // Up to 2 retries on transient cold-start timeout / 5xx (never retries 404).
  if (!result.ok && result.status >= 500) {
    result = await attemptFetch();
  }
  if (!result.ok && result.status >= 500) {
    result = await attemptFetch();
  }

  // If the backend is transiently unavailable (e.g. Render wake), serve recently verified
  // positive cache up to 5 minutes so verified schools never flash an error page.
  if (!result.ok && result.status >= 500 && cached && Date.now() - cached.fetchedAt < DOMAIN_STALE_FALLBACK_MS) {
    return { ok: true, status: 200, data: cached.data };
  }

  return result;
}
