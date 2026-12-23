// frontend/proxy.ts
import { NextResponse, type NextRequest } from "next/server";
import {
  PUBLIC_SCHOOL_PATHS,
  evaluateDomainRoutingDecision,
  extractPlatformSubdomainSlug,
  isPlatformControlHost,
  normalizeRequestHostname,
  resolvePublicDomain,
} from "@/lib/tenant-domain";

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

  const rawHost =
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    request.nextUrl.hostname;
  const hostname = normalizeRequestHostname(rawHost);

  const previewToken = request.nextUrl.searchParams.get("preview_token");

  const isSensitiveControlPath =
    Boolean(previewToken) ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/activate") ||
    pathname.startsWith("/portal") ||
    pathname.startsWith("/api");

  // Platform root / control hostnames (www.educationosbd.com, educationosbd.com, *.vercel.app, localhost)
  if (!hostname || isPlatformControlHost(hostname)) {
    const reqHeaders = new Headers(request.headers);
    const schoolPathMatch = pathname.match(/^\/school\/[^/]+(\/.*)?$/);
    if (schoolPathMatch) {
      reqHeaders.set("x-educationos-pathname", schoolPathMatch[1] || "/");
    }
    if (previewToken) {
      reqHeaders.set("x-educationos-preview-token", previewToken);
    }
    const res =
      schoolPathMatch || previewToken
        ? NextResponse.next({ request: { headers: reqHeaders } })
        : NextResponse.next();
    if (isSensitiveControlPath) {
      res.headers.set("Cache-Control", "private, no-store, max-age=0");
    }
    return res;
  }

  const lookup = await resolvePublicDomain(hostname, 6000);

  // Unknown or unverified custom domain / unknown *.educationosbd.com subdomain -> safe 404
  if (lookup.status === 404 || (lookup.ok && !lookup.data?.found)) {
    const notFoundUrl = request.nextUrl.clone();
    notFoundUrl.pathname = "/domain-not-found";
    const res = NextResponse.rewrite(notFoundUrl, { status: 404 });
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("Vary", "Host, X-Forwarded-Host");
    return res;
  }

  // Backend temporarily waking from idle: preserve platform subdomain routing without exposing SaaS root / false 404
  if (!lookup.ok || !lookup.data) {
    const fallbackSlug = extractPlatformSubdomainSlug(hostname);
    if (
      fallbackSlug &&
      (PUBLIC_SCHOOL_PATHS.has(pathname) ||
        pathname === "/sitemap.xml" ||
        pathname === "/robots.txt" ||
        pathname === "/manifest.json")
    ) {
      const fallbackHeaders = new Headers(request.headers);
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
      return res;
    }
    // Fail closed for custom domains: never fall through to the EducationOS platform
    // homepage or platform manifest when tenant resolution is unavailable.
    const unavailableUrl = request.nextUrl.clone();
    unavailableUrl.pathname = "/domain-not-found";
    unavailableUrl.searchParams.set("reason", "unavailable");
    const unavailable = NextResponse.rewrite(unavailableUrl, { status: 503 });
    unavailable.headers.set("Cache-Control", "private, no-store, max-age=0");
    unavailable.headers.set("Vary", "Host, X-Forwarded-Host");
    unavailable.headers.set("Retry-After", "30");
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
    return NextResponse.redirect(new URL(decision.targetUrl), decision.statusCode || 308);
  }

  // Forward verified public branding & canonical SEO metadata via request headers (never used for auth!)
  const requestHeaders = new Headers(request.headers);
  if (resolved.tenant_id) requestHeaders.set("x-educationos-tenant-id", resolved.tenant_id);
  if (resolved.school_name) requestHeaders.set("x-educationos-school-name", resolved.school_name);
  if (resolved.website_slug) requestHeaders.set("x-educationos-website-slug", resolved.website_slug);
  if (previewToken) requestHeaders.set("x-educationos-preview-token", previewToken);
  requestHeaders.set("x-educationos-hostname", hostname);
  requestHeaders.set("x-educationos-canonical-host", decision.canonicalHost);
  requestHeaders.set("x-educationos-prevent-indexing", decision.preventIndexing ? "1" : "0");
  requestHeaders.set("x-educationos-pathname", pathname);
  requestHeaders.set("x-educationos-base-path", "");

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
