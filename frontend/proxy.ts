// frontend/proxy.ts
import { NextResponse, type NextRequest } from "next/server";
import {
  PUBLIC_SCHOOL_PATHS,
  evaluateDomainRoutingDecision,
  extractPlatformSubdomainSlug,
  extractTrustedRequestHostname,
  isPlatformControlHost,
  isPublicSchoolPath,
  resolvePublicDomain,
} from "@/lib/tenant-domain";

const INTERNAL_HEADER_PREFIX = "x-educationos-";

function createSanitizedHeaders(inbound: Headers): Headers {
  const clean = new Headers(inbound);
  for (const key of Array.from(clean.keys())) {
    if (key.toLowerCase().startsWith(INTERNAL_HEADER_PREFIX)) {
      clean.delete(key);
    }
  }
  return clean;
}

const SKIP_PREFIXES = [
  "/_next",
  "/api",
  "/icons",
  "/images",
  "/sw.js",
  "/domain-not-found",
];

function shouldSkipPath(pathname: string): boolean {
  if (pathname === "/sitemap.xml" || pathname === "/robots.txt" || pathname === "/manifest.json" || pathname === "/favicon.ico") {
    return false;
  }
  if (SKIP_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return true;
  }
  return /\.[a-zA-Z0-9]{2,6}$/.test(pathname);
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (shouldSkipPath(pathname)) {
    return NextResponse.next();
  }

  const hostname = extractTrustedRequestHostname(
    request.headers.get("host"),
    request.headers.get("x-forwarded-host"),
    request.nextUrl.hostname
  );

  const previewToken = request.nextUrl.searchParams.get("preview_token");

  const isSensitiveControlPath =
    Boolean(previewToken) ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/activate") ||
    pathname.startsWith("/portal") ||
    pathname.startsWith("/api");

  // HRT Labs is a platform-owned brand host, not a tenant custom domain.
  // Keep it outside tenant-domain resolution and rewrite internally to its isolated route.
  if (hostname === "hrtlabs.educationosbd.com") {
    const hrtHeaders = createSanitizedHeaders(request.headers);
    hrtHeaders.set("x-educationos-platform-site", "hrt-labs");
    const hrtUrl = request.nextUrl.clone();
    hrtUrl.pathname = pathname === "/" ? "/hrt-labs" : (pathname === "/hrt-labs" || pathname.startsWith("/hrt-labs/") ? pathname : `/hrt-labs${pathname}`);
    const hrtResponse = NextResponse.rewrite(hrtUrl, { request: { headers: hrtHeaders } });
    hrtResponse.headers.set("Vary", "Host, X-Forwarded-Host");
    hrtResponse.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    hrtResponse.headers.set("X-Content-Type-Options", "nosniff");
    hrtResponse.headers.set("X-Frame-Options", "SAMEORIGIN");
    hrtResponse.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    return hrtResponse;
  }

  // Platform root / control hostnames (www.educationosbd.com, educationosbd.com, *.vercel.app, localhost)
  if (!hostname || isPlatformControlHost(hostname)) {
    const reqHeaders = createSanitizedHeaders(request.headers);
    const schoolPathMatch = pathname.match(/^\/school\/[^/]+(\/.*)?$/);
    if (schoolPathMatch) {
      reqHeaders.set("x-educationos-pathname", schoolPathMatch[1] || "/");
    }
    if (previewToken) {
      reqHeaders.set("x-educationos-preview-token", previewToken);
    }
    const res = NextResponse.next({ request: { headers: reqHeaders } });
    if (isSensitiveControlPath) {
      res.headers.set("Cache-Control", "private, no-store, max-age=0");
    }
    return res;
  }

  const lookup = await resolvePublicDomain(hostname, 4000);

  // Unknown, unverified, or explicitly revoked hostname -> fail closed with 404
  if (lookup.status === 404 || lookup.status === 400 || (lookup.ok && !lookup.data?.found)) {
    const notFoundUrl = request.nextUrl.clone();
    notFoundUrl.pathname = "/domain-not-found";
    if (lookup.reason === "revoked") {
      notFoundUrl.searchParams.set("reason", "revoked");
    }
    const res = NextResponse.rewrite(notFoundUrl, { status: 404 });
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("Vary", "Host, X-Forwarded-Host");
    if (lookup.correlationId) {
      res.headers.set("X-EducationOS-Correlation-Id", lookup.correlationId);
    }
    return res;
  }

  // Backend temporarily unreachable with NO trusted edge/L1 mapping
  if (!lookup.ok || !lookup.data) {
    const fallbackSlug = extractPlatformSubdomainSlug(hostname);
    if (
      fallbackSlug &&
      (isPublicSchoolPath(pathname) ||
        pathname === "/sitemap.xml" ||
        pathname === "/robots.txt" ||
        pathname === "/manifest.json")
    ) {
      const fallbackHeaders = createSanitizedHeaders(request.headers);
      fallbackHeaders.set("x-educationos-website-slug", fallbackSlug);
      fallbackHeaders.set("x-educationos-hostname", hostname);
      fallbackHeaders.set("x-educationos-canonical-host", hostname);
      fallbackHeaders.set("x-educationos-pathname", pathname);
      fallbackHeaders.set("x-educationos-base-path", "");
      if (previewToken) fallbackHeaders.set("x-educationos-preview-token", previewToken);
      const siteUrl = request.nextUrl.clone();
      siteUrl.pathname = pathname === "/" ? `/school/${fallbackSlug}` : `/school/${fallbackSlug}${pathname}`;
      const res = NextResponse.rewrite(siteUrl, { request: { headers: fallbackHeaders } });
      res.headers.set("Vary", "Host, X-Forwarded-Host");
      if (lookup.correlationId) {
        res.headers.set("X-EducationOS-Correlation-Id", lookup.correlationId);
      }
      return res;
    }
    // Fail closed for uncached custom domains: never fall through to EducationOS platform
    // homepage or another tenant when resolution is unavailable.
    const unavailableUrl = request.nextUrl.clone();
    unavailableUrl.pathname = "/domain-not-found";
    unavailableUrl.searchParams.set("reason", "unavailable");
    if (lookup.correlationId) {
      unavailableUrl.searchParams.set("ref", lookup.correlationId);
    }
    const unavailable = NextResponse.rewrite(unavailableUrl, { status: 503 });
    unavailable.headers.set("Cache-Control", "private, no-store, max-age=0");
    unavailable.headers.set("Vary", "Host, X-Forwarded-Host");
    unavailable.headers.set("Retry-After", "15");
    if (lookup.correlationId) {
      unavailable.headers.set("X-EducationOS-Correlation-Id", lookup.correlationId);
    }
    return unavailable;
  }

  const resolved = lookup.data;
  const decision = evaluateDomainRoutingDecision(
    hostname,
    pathname,
    search,
    resolved,
    Boolean(previewToken)
  );

  if (decision.action === "redirect" && decision.targetUrl) {
    const redir = NextResponse.redirect(new URL(decision.targetUrl), decision.statusCode || 308);
    if (lookup.source) redir.headers.set("X-EducationOS-Resolution", lookup.source);
    return redir;
  }

  // Strip untrusted inbound x-educationos-* headers before setting authoritative public metadata
  // (never used for private API authentication/authorization!).
  const requestHeaders = createSanitizedHeaders(request.headers);
  if (resolved.tenant_id) requestHeaders.set("x-educationos-tenant-id", resolved.tenant_id);
  if (resolved.school_name) requestHeaders.set("x-educationos-school-name", resolved.school_name);
  if (resolved.website_slug) requestHeaders.set("x-educationos-website-slug", resolved.website_slug);
  if (previewToken) requestHeaders.set("x-educationos-preview-token", previewToken);
  requestHeaders.set("x-educationos-hostname", hostname);
  requestHeaders.set("x-educationos-canonical-host", decision.canonicalHost);
  requestHeaders.set("x-educationos-prevent-indexing", decision.preventIndexing ? "1" : "0");
  requestHeaders.set("x-educationos-pathname", pathname);
  requestHeaders.set("x-educationos-base-path", "");

  if (decision.action === "not_found") {
    const notFoundUrl = request.nextUrl.clone();
    notFoundUrl.pathname = "/domain-not-found";
    notFoundUrl.searchParams.set("reason", "page_not_found");
    const res = NextResponse.rewrite(notFoundUrl, { status: 404 });
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Vary", "Host, X-Forwarded-Host");
    if (lookup.correlationId) {
      res.headers.set("X-EducationOS-Correlation-Id", lookup.correlationId);
    }
    return res;
  }

  if (decision.action === "redirect_admin_login") {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("tab", "staff");
    loginUrl.searchParams.set("host", hostname);
    return NextResponse.redirect(loginUrl, 307);
  }

  if (decision.action === "rewrite_site" && decision.rewritePath) {
    const siteUrl = request.nextUrl.clone();
    siteUrl.pathname = decision.rewritePath;
    const res = NextResponse.rewrite(siteUrl, { request: { headers: requestHeaders } });
    res.headers.set("Vary", "Host, X-Forwarded-Host");
    res.headers.set("Link", `<https://${decision.canonicalHost}${pathname}>; rel="canonical"`);
    if (lookup.source) res.headers.set("X-EducationOS-Resolution", lookup.source);
    if (lookup.correlationId) res.headers.set("X-EducationOS-Correlation-Id", lookup.correlationId);
    if (previewToken) {
      res.headers.set("Cache-Control", "private, no-store, max-age=0");
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
    } else if (decision.preventIndexing) {
      res.headers.set("X-Robots-Tag", "noindex, follow");
    }
    return res;
  }

  if (decision.action === "rewrite_portal") {
    const portalUrl = request.nextUrl.clone();
    portalUrl.pathname = "/portal";
    portalUrl.searchParams.set("host", hostname);
    const res = NextResponse.rewrite(portalUrl, { request: { headers: requestHeaders } });
    res.headers.set("Vary", "Host, X-Forwarded-Host");
    return res;
  }

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Vary", "Host, X-Forwarded-Host");
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
