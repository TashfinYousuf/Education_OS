// frontend/lib/tenant-domain.ts
import { resolveApiUrl } from "./api-client.ts";

export const PLATFORM_CONTROL_HOSTS = new Set([
  "educationosbd.com",
  "www.educationosbd.com",
  "api.educationosbd.com",
  "admin.educationosbd.com",
  "app.educationosbd.com",
  "hrtlabs.educationosbd.com",
  "localhost",
  "127.0.0.1",
]);

export const RESERVED_SUBDOMAINS = new Set([
  "www", "api", "app", "admin", "mail", "smtp", "imap", "pop", "mx",
  "security", "billing", "noreply", "offers", "support", "docs", "help",
  "status", "cdn", "assets", "static", "login", "portal", "dashboard",
  "platform", "oauth", "auth", "webhook", "webhooks", "cname", "ns1", "ns2",
  "verify", "activate", "onboard", "educationos", "hrtlabs",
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
  status?: "active" | "pending" | "revoked" | "failed" | string | null;
  revocation_version?: number | null;
  verified_at?: string | null;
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

const VALID_HOSTNAME_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$|^localhost$|^127\.0\.0\.1$/;

export function normalizeRequestHostname(rawHost: string | null | undefined): string {
  if (!rawHost) return "";
  let first = rawHost.split(",")[0].trim().toLowerCase();
  if (!first || first.length > 255 || /[\s/\\@\x00-\x1f]/.test(first.replace(/^https?:\/\//, ""))) {
    return "";
  }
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
  const cleaned = first.replace(/\.+$/, "");
  if (!cleaned || cleaned.length > 253) return "";
  return VALID_HOSTNAME_RE.test(cleaned) ? cleaned : "";
}

/**
 * Extracts a trusted hostname from inbound request headers.
 * Rejects malformed or spoofed multi-value/injected headers.
 */
export function extractTrustedRequestHostname(
  hostHeader: string | null | undefined,
  forwardedHostHeader: string | null | undefined,
  urlHostname: string | null | undefined
): string {
  // Prefer the direct Host header set by the edge proxy; only use x-forwarded-host
  // when host is absent or internal (e.g. localhost / *.vercel.app behind trusted proxy).
  const direct = normalizeRequestHostname(hostHeader);
  const forwarded = normalizeRequestHostname(forwardedHostHeader);
  const fallback = normalizeRequestHostname(urlHostname);

  if (direct && !direct.endsWith(".vercel.app") && direct !== "localhost" && direct !== "127.0.0.1") {
    return direct;
  }
  if (forwarded) {
    return forwarded;
  }
  return direct || fallback;
}

/**
 * Encodes a normalized full hostname into a durable Edge Config / KV key.
 * Always includes the full normalized hostname (never slug-only).
 */
export function encodeDomainRegistryKey(hostname: string): string {
  const clean = normalizeRequestHostname(hostname);
  if (!clean) return "";
  return `host__${clean.replace(/[^a-z0-9]/g, "_")}`;
}

export function encodeSiteSnapshotKey(slug: string): string {
  const clean = String(slug || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return clean ? `site__${clean}` : "";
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
  "/careers",
  "/careers/submit-cv",
  "/careers/application-success",
  "/opengraph-image",
]);

const DYNAMIC_PUBLIC_CAREER_PATH_RE = /^\/careers\/[a-z0-9][a-z0-9-]{0,99}(?:\/apply)?$/;

/**
 * Checks whether a pathname is an explicitly approved public school route
 * (static allowlist or verified dynamic career vacancy slug).
 * Platform-only routes (/pricing, /dashboard, /login, etc.) always return false.
 */
export function isPublicSchoolPath(pathname: string): boolean {
  if (PUBLIC_SCHOOL_PATHS.has(pathname)) return true;
  if (DYNAMIC_PUBLIC_CAREER_PATH_RE.test(pathname)) return true;
  return false;
}

export const INDEXABLE_SCHOOL_SITEMAP_PATHS = new Set<string>([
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
  "/admissions",
  "/notices",
  "/gallery",
  "/teachers",
  "/contact",
  "/careers",
  "/privacy",
  "/terms",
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
  action: "redirect" | "rewrite_site" | "rewrite_portal" | "redirect_admin_login" | "not_found" | "next";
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
    isPublicSchoolPath(pathname)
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

  // Strict tenant route isolation: block platform-only paths (/pricing, /features,
  // /login, /onboard, /dashboard, /help, /security, /solutions, etc.) on tenant hosts
  // with a tenant-scoped HTTP 404 so EducationOS SaaS pages never leak onto school domains.
  if (!resolved.is_platform_host) {
    return {
      action: "not_found",
      statusCode: 404,
      canonicalHost: effectiveCanonical,
      preventIndexing: true,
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
const EDGE_REGISTRY_TIMEOUT_MS = 1_500;
const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_OPEN_MS = 30_000;

export type DomainResolutionSource =
  | "l1_cache"
  | "edge_registry"
  | "backend_live"
  | "l1_stale"
  | "none";

export interface DomainResolveResult {
  ok: boolean;
  status: number;
  data: ResolvedDomainMetadata | null;
  source?: DomainResolutionSource;
  correlationId?: string;
  reason?: "ok" | "invalid_host" | "not_found" | "revoked" | "upstream_unavailable";
  attempts?: number;
  latencyMs?: number;
}

interface CachedDomainEntry {
  data: ResolvedDomainMetadata;
  fetchedAt: number;
}

const positiveDomainCache = new Map<string, CachedDomainEntry>();
const inFlightLookups = new Map<string, Promise<DomainResolveResult>>();
let consecutiveUpstreamFailures = 0;
let circuitOpenUntil = 0;

export function clearDomainResolveCache(): void {
  positiveDomainCache.clear();
  inFlightLookups.clear();
  consecutiveUpstreamFailures = 0;
  circuitOpenUntil = 0;
}

export function invalidateDomainCacheEntry(hostname: string): void {
  const clean = normalizeRequestHostname(hostname);
  if (clean) positiveDomainCache.delete(clean);
}

function hashHostname(hostname: string): string {
  let h = 2166136261;
  for (let i = 0; i < hostname.length; i++) {
    h ^= hostname.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function createCorrelationId(): string {
  return `dom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function emitDomainTelemetry(payload: {
  correlationId: string;
  hostname: string;
  source: DomainResolutionSource;
  status: number;
  reason: string;
  attempts: number;
  latencyMs: number;
  circuitOpen: boolean;
}): void {
  if (process.env.NODE_ENV === "test") return;
  try {
    console.info(
      JSON.stringify({
        event: "educationos.domain_resolution",
        correlation_id: payload.correlationId,
        hostname_hash: hashHostname(payload.hostname),
        source: payload.source,
        status: payload.status,
        reason: payload.reason,
        attempts: payload.attempts,
        latency_ms: payload.latencyMs,
        circuit_open: payload.circuitOpen,
        ts: new Date().toISOString(),
      })
    );
  } catch {
    // Never fail request on telemetry serialization
  }
}

function writePositiveDomainCache(hostname: string, data: ResolvedDomainMetadata): void {
  if (!data?.found) return;
  if (data.status && data.status !== "active") return;
  if (positiveDomainCache.size >= DOMAIN_CACHE_MAX_ENTRIES) {
    const oldestKey = positiveDomainCache.keys().next().value;
    if (oldestKey) positiveDomainCache.delete(oldestKey);
  }
  positiveDomainCache.set(hostname, { data, fetchedAt: Date.now() });
}

function isTrustedEdgeRecord(cleanHost: string, record: unknown): record is ResolvedDomainMetadata {
  if (!record || typeof record !== "object") return false;
  const r = record as ResolvedDomainMetadata;
  if (r.found !== true) return false;
  if (!r.tenant_id || !r.domain_id) return false;
  if (normalizeRequestHostname(r.hostname) !== cleanHost) return false;
  if (r.status && r.status !== "active") return false;
  return true;
}

/**
 * Reads an item from the durable Vercel Edge Config store (EDGE_CONFIG env var)
 * without requiring an extra SDK dependency. Works identically in Edge & Node runtimes.
 */
export async function readEdgeConfigItem<T = unknown>(
  key: string,
  timeoutMs: number = EDGE_REGISTRY_TIMEOUT_MS
): Promise<{ found: boolean; value: T | null; error?: boolean }> {
  const conn = process.env.EDGE_CONFIG;
  if (!conn || !key) return { found: false, value: null };
  let itemUrl: string;
  try {
    const parsed = new URL(conn);
    const token = parsed.searchParams.get("token");
    const basePath = parsed.pathname.replace(/\/$/, "");
    const target = new URL(`${parsed.origin}${basePath}/item/${encodeURIComponent(key)}`);
    if (token) target.searchParams.set("token", token);
    itemUrl = target.toString();
  } catch {
    return { found: false, value: null, error: true };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(itemUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (res.status === 404) {
      return { found: false, value: null };
    }
    if (!res.ok) {
      return { found: false, value: null, error: true };
    }
    const val = (await res.json()) as T;
    if (val === null || val === undefined) {
      return { found: false, value: null };
    }
    return { found: true, value: val };
  } catch {
    return { found: false, value: null, error: true };
  } finally {
    clearTimeout(timer);
  }
}

export async function resolvePublicDomain(
  hostname: string,
  timeoutMs: number = 4000
): Promise<DomainResolveResult> {
  const startedAt = Date.now();
  const correlationId = createCorrelationId();
  const cleanHost = normalizeRequestHostname(hostname);
  if (!cleanHost) {
    return {
      ok: false,
      status: 400,
      data: null,
      source: "none",
      correlationId,
      reason: "invalid_host",
      attempts: 0,
      latencyMs: Date.now() - startedAt,
    };
  }

  // 1. Fresh L1 memory cache (strictly keyed by normalized full hostname)
  const cached = positiveDomainCache.get(cleanHost);
  const now = Date.now();
  if (cached && now - cached.fetchedAt < DOMAIN_CACHE_TTL_MS) {
    return {
      ok: true,
      status: 200,
      data: cached.data,
      source: "l1_cache",
      correlationId,
      reason: "ok",
      attempts: 0,
      latencyMs: Date.now() - startedAt,
    };
  }

  // Deduplicate concurrent cold-start lookups for the same hostname
  const existingFlight = inFlightLookups.get(cleanHost);
  if (existingFlight) {
    return existingFlight;
  }

  const runLookup = async (): Promise<DomainResolveResult> => {
    // 2. Durable L2 Edge Registry (Vercel Edge Config) — zero backend/Render dependency!
    const registryKey = encodeDomainRegistryKey(cleanHost);
    if (process.env.EDGE_CONFIG && registryKey) {
      const edgeItem = await readEdgeConfigItem<ResolvedDomainMetadata>(registryKey);
      if (edgeItem.found && edgeItem.value) {
        if (edgeItem.value.status === "revoked") {
          positiveDomainCache.delete(cleanHost);
          const revokedRes: DomainResolveResult = {
            ok: false,
            status: 404,
            data: null,
            source: "edge_registry",
            correlationId,
            reason: "revoked",
            attempts: 1,
            latencyMs: Date.now() - startedAt,
          };
          emitDomainTelemetry({
            correlationId,
            hostname: cleanHost,
            source: "edge_registry",
            status: 404,
            reason: "revoked",
            attempts: 1,
            latencyMs: revokedRes.latencyMs || 0,
            circuitOpen: Date.now() < circuitOpenUntil,
          });
          return revokedRes;
        }
        if (isTrustedEdgeRecord(cleanHost, edgeItem.value)) {
          writePositiveDomainCache(cleanHost, edgeItem.value);
          const edgeRes: DomainResolveResult = {
            ok: true,
            status: 200,
            data: edgeItem.value,
            source: "edge_registry",
            correlationId,
            reason: "ok",
            attempts: 1,
            latencyMs: Date.now() - startedAt,
          };
          emitDomainTelemetry({
            correlationId,
            hostname: cleanHost,
            source: "edge_registry",
            status: 200,
            reason: "ok",
            attempts: 1,
            latencyMs: edgeRes.latencyMs || 0,
            circuitOpen: Date.now() < circuitOpenUntil,
          });
          return edgeRes;
        }
      }
    }

    // 3. Authoritative L3 Backend resolver (with bounded retry & circuit breaker)
    const circuitOpen = Date.now() < circuitOpenUntil;
    let attempts = 0;

    const attemptFetch = async (): Promise<DomainResolveResult> => {
      attempts += 1;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(
          resolveApiUrl(`/api/v1/domains/resolve?hostname=${encodeURIComponent(cleanHost)}`),
          {
            method: "GET",
            headers: {
              Accept: "application/json",
              "X-Correlation-ID": correlationId,
            },
            cache: "no-store",
            signal: controller.signal,
          }
        );
        if (res.status === 404) {
          consecutiveUpstreamFailures = 0;
          positiveDomainCache.delete(cleanHost);
          return {
            ok: false,
            status: 404,
            data: null,
            source: "backend_live",
            correlationId,
            reason: "not_found",
            attempts,
            latencyMs: Date.now() - startedAt,
          };
        }
        if (!res.ok) {
          return {
            ok: false,
            status: res.status,
            data: null,
            source: "backend_live",
            correlationId,
            reason: "upstream_unavailable",
            attempts,
            latencyMs: Date.now() - startedAt,
          };
        }
        const data = (await res.json()) as ResolvedDomainMetadata;
        consecutiveUpstreamFailures = 0;
        if (data?.status === "revoked") {
          positiveDomainCache.delete(cleanHost);
          return {
            ok: false,
            status: 404,
            data: null,
            source: "backend_live",
            correlationId,
            reason: "revoked",
            attempts,
            latencyMs: Date.now() - startedAt,
          };
        }
        if (data?.found) {
          writePositiveDomainCache(cleanHost, data);
          return {
            ok: true,
            status: res.status,
            data,
            source: "backend_live",
            correlationId,
            reason: "ok",
            attempts,
            latencyMs: Date.now() - startedAt,
          };
        }
        positiveDomainCache.delete(cleanHost);
        return {
          ok: false,
          status: 404,
          data,
          source: "backend_live",
          correlationId,
          reason: "not_found",
          attempts,
          latencyMs: Date.now() - startedAt,
        };
      } catch {
        return {
          ok: false,
          status: 503,
          data: null,
          source: "backend_live",
          correlationId,
          reason: "upstream_unavailable",
          attempts,
          latencyMs: Date.now() - startedAt,
        };
      } finally {
        clearTimeout(timer);
      }
    };

    let result: DomainResolveResult;
    if (circuitOpen) {
      result = {
        ok: false,
        status: 503,
        data: null,
        source: "none",
        correlationId,
        reason: "upstream_unavailable",
        attempts: 0,
        latencyMs: Date.now() - startedAt,
      };
    } else {
      result = await attemptFetch();
      // Bounded single retry on transient 5xx/timeout (never retries 404)
      if (!result.ok && result.status >= 500) {
        result = await attemptFetch();
      }
      if (!result.ok && result.status >= 500) {
        consecutiveUpstreamFailures += 1;
        if (consecutiveUpstreamFailures >= CIRCUIT_FAILURE_THRESHOLD) {
          circuitOpenUntil = Date.now() + CIRCUIT_OPEN_MS;
        }
      }
    }

    // 4. Stale-if-error fallback ONLY for previously verified active mappings within freshness window
    if (
      !result.ok &&
      result.status >= 500 &&
      cached &&
      Date.now() - cached.fetchedAt < DOMAIN_STALE_FALLBACK_MS
    ) {
      const staleRes: DomainResolveResult = {
        ok: true,
        status: 200,
        data: cached.data,
        source: "l1_stale",
        correlationId,
        reason: "ok",
        attempts,
        latencyMs: Date.now() - startedAt,
      };
      emitDomainTelemetry({
        correlationId,
        hostname: cleanHost,
        source: "l1_stale",
        status: 200,
        reason: "stale_if_error",
        attempts,
        latencyMs: staleRes.latencyMs || 0,
        circuitOpen: Date.now() < circuitOpenUntil,
      });
      return staleRes;
    }

    emitDomainTelemetry({
      correlationId,
      hostname: cleanHost,
      source: result.source || "none",
      status: result.status,
      reason: result.reason || "unknown",
      attempts,
      latencyMs: Date.now() - startedAt,
      circuitOpen: Date.now() < circuitOpenUntil,
    });
    return result;
  };

  const promise = runLookup().finally(() => {
    inFlightLookups.delete(cleanHost);
  });
  inFlightLookups.set(cleanHost, promise);
  return promise;
}
