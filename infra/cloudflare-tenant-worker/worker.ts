/**
 * EducationOS — Multi-Tenant Institutional Edge Delivery Worker (Cloudflare Workers + KV)
 *
 * Architectural role:
 * - Decouples verified public institutional websites from the EducationOS dashboard/backend.
 * - Resolves hostnames strictly from authoritative KV records (`host__<normalized_hostname>`).
 * - Rejects unknown, unverified, and explicitly revoked hostnames with fail-closed HTTP 404.
 * - Strips untrusted inbound `x-educationos-*` headers and never trusts spoofed `x-forwarded-host`.
 * - Never falls back to Kids Shine or any default tenant on lookup failure.
 * - Proxies public admission intake with explicit durable acknowledgement or retryable 503.
 */

export interface Env {
  TENANT_DOMAINS: KVNamespace;
  ORIGIN_FRONTEND_URL: string;
  ORIGIN_BACKEND_URL: string;
  ADMISSION_QUEUE?: Queue;
}

export interface EdgeDomainMapping {
  found: boolean;
  hostname: string;
  tenant_id: string;
  domain_id: string;
  domain_type: "custom_domain" | "platform_subdomain";
  is_primary: boolean;
  should_redirect: boolean;
  canonical_hostname: string;
  status: "active" | "revoked" | "pending";
  revocation_version: number;
  website_slug: string;
  website_published: boolean;
  snapshot_version?: string;
}

const VALID_HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function normalizeHostname(raw: string | null | undefined): string {
  if (!raw) return "";
  const first = raw.split(",")[0].trim().toLowerCase();
  if (!first || first.length > 255 || /[\s/\\@\x00-\x1f]/.test(first)) return "";
  const hostOnly = first.includes(":") ? first.split(":", 1)[0] : first;
  const cleaned = hostOnly.replace(/\.+$/, "");
  return VALID_HOST_RE.test(cleaned) ? cleaned : "";
}

export function hostKey(hostname: string): string {
  const clean = normalizeHostname(hostname);
  return clean ? `host__${clean.replace(/[^a-z0-9]/g, "_")}` : "";
}

function stripInternalHeaders(headers: Headers): Headers {
  const clean = new Headers(headers);
  for (const k of Array.from(clean.keys())) {
    if (k.toLowerCase().startsWith("x-educationos-")) {
      clean.delete(k);
    }
  }
  return clean;
}

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  // Always trust the Worker's own URL host (authoritative Cloudflare edge Host),
  // NEVER arbitrary client-supplied x-forwarded-host headers.
  const hostname = normalizeHostname(url.hostname);
  if (!hostname) {
    return new Response("Invalid hostname", { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const key = hostKey(hostname);
  let mapping: EdgeDomainMapping | null = null;
  try {
    mapping = await env.TENANT_DOMAINS.get<EdgeDomainMapping>(key, "json");
  } catch {
    return new Response("Service temporarily unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store", "Retry-After": "15" },
    });
  }

  // Fail closed for unknown, unverified, mismatched, or explicitly revoked domains.
  if (
    !mapping ||
    !mapping.found ||
    mapping.status !== "active" ||
    !mapping.tenant_id ||
    !mapping.domain_id ||
    normalizeHostname(mapping.hostname) !== hostname
  ) {
    return new Response("Institution website not found or verification pending.", {
      status: 404,
      headers: { "Cache-Control": "no-store", Vary: "Host" },
    });
  }

  // Canonical 308 redirect (e.g. www.kidsshinebd.com -> kidsshinebd.com)
  const canonical = normalizeHostname(mapping.canonical_hostname);
  if (mapping.should_redirect && canonical && canonical !== hostname) {
    return Response.redirect(`https://${canonical}${url.pathname}${url.search}`, 308);
  }

  // Separate public admission intake: never claim success without durable acknowledgement
  if (url.pathname.startsWith("/api/v1/public/site/admissions/")) {
    const backendTarget = new URL(url.pathname + url.search, env.ORIGIN_BACKEND_URL);
    const fwdHeaders = stripInternalHeaders(request.headers);
    fwdHeaders.set("Origin", `https://${hostname}`);
    fwdHeaders.set("X-EducationOS-Tenant-Id", mapping.tenant_id);
    try {
      const upstream = await fetch(backendTarget.toString(), {
        method: request.method,
        headers: fwdHeaders,
        body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      });
      return new Response(upstream.body, {
        status: upstream.status,
        headers: upstream.headers,
      });
    } catch {
      return new Response(
        JSON.stringify({
          detail: "Admission intake is temporarily busy. Your submission was NOT saved — please retry in a moment.",
          retryable: true,
        }),
        {
          status: 503,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": "15" },
        }
      );
    }
  }

  // Forward verified public website request to frontend origin with authoritative headers
  const originUrl = new URL(url.pathname + url.search, env.ORIGIN_FRONTEND_URL);
  const fwdHeaders = stripInternalHeaders(request.headers);
  fwdHeaders.set("Host", new URL(env.ORIGIN_FRONTEND_URL).host);
  fwdHeaders.set("X-Forwarded-Host", hostname);
  fwdHeaders.set("X-EducationOS-Edge-Verified", "1");

  const upstream = await fetch(originUrl.toString(), {
    method: request.method,
    headers: fwdHeaders,
    redirect: "manual",
  });

  const respHeaders = new Headers(upstream.headers);
  respHeaders.set("X-EducationOS-Edge-Plane", "cloudflare-worker");
  respHeaders.set("Vary", "Host");
  return new Response(upstream.body, { status: upstream.status, headers: respHeaders });
}

export default {
  fetch: handleRequest,
};
