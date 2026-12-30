import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { normalizeRequestHostname } from "@/lib/tenant-domain";
import { fetchPublicBootstrapForMetadata } from "@/lib/website-api";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const hdrs = await headers();
  const preventIndexing = hdrs.get("x-educationos-prevent-indexing") === "1";
  const canonicalHeader = normalizeRequestHostname(hdrs.get("x-educationos-canonical-host"));
  const hostHeader = normalizeRequestHostname(hdrs.get("x-forwarded-host") || hdrs.get("host"));

  const site = await fetchPublicBootstrapForMetadata(slug);
  if (!site || site.is_preview) {
    return new NextResponse("User-agent: *\nDisallow: /\n", {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const canonicalHost =
    canonicalHeader ||
    normalizeRequestHostname(site.seo_settings?.canonical_domain) ||
    normalizeRequestHostname(site.domain?.canonical_hostname) ||
    hostHeader;

  if (preventIndexing) {
    const body = canonicalHost
      ? `User-agent: *\nDisallow: /\nSitemap: https://${canonicalHost}/sitemap.xml\n`
      : `User-agent: *\nDisallow: /\n`;
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=300, must-revalidate",
        "Vary": "Host, X-Forwarded-Host",
      },
    });
  }

  const sitemapUrl = canonicalHost
    ? `https://${canonicalHost}/sitemap.xml`
    : `/school/${site.slug}/sitemap.xml`;
  const body = `User-agent: *\nAllow: /\nDisallow: /dashboard/\nDisallow: /api/\nDisallow: /login\nDisallow: /parent-portal\nDisallow: /*?preview_token=\nSitemap: ${sitemapUrl}\n`;
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300, must-revalidate",
      "Vary": "Host, X-Forwarded-Host",
    },
  });
}
