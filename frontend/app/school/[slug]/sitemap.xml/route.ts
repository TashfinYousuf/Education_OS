import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { INDEXABLE_SCHOOL_SITEMAP_PATHS, normalizeRequestHostname } from "@/lib/tenant-domain";
import { fetchPublicBootstrapForMetadata } from "@/lib/website-api";

export const dynamic = "force-dynamic";

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const hdrs = await headers();
  const canonicalHeader = normalizeRequestHostname(hdrs.get("x-educationos-canonical-host"));
  const hostHeader = normalizeRequestHostname(hdrs.get("x-forwarded-host") || hdrs.get("host"));

  const site = await fetchPublicBootstrapForMetadata(slug);
  if (!site || site.is_preview) {
    return new NextResponse("Sitemap not found.", { status: 404 });
  }

  const canonicalHost =
    canonicalHeader ||
    normalizeRequestHostname(site.seo_settings?.canonical_domain) ||
    normalizeRequestHostname(site.domain?.canonical_hostname) ||
    hostHeader;

  const isTenantHost = Boolean(canonicalHeader || hostHeader.endsWith(".educationosbd.com") || (canonicalHost && hostHeader === canonicalHost));
  const baseUrl = canonicalHost
    ? `https://${canonicalHost}${isTenantHost ? "" : `/school/${site.slug}`}`
    : `/school/${site.slug}`;

  const lastMod = site.published_at || new Date().toISOString();
  const paths = Array.from(INDEXABLE_SCHOOL_SITEMAP_PATHS);
  const urlNodes = paths
    .map((p) => {
      const loc = p === "/" ? baseUrl : `${baseUrl}${p}`;
      const priority = p === "/" ? "1.0" : p === "/admissions" || p === "/academics" ? "0.9" : "0.7";
      return `  <url>\n    <loc>${xmlEscape(loc)}</loc>\n    <lastmod>${xmlEscape(lastMod)}</lastmod>\n    <changefreq>${p === "/" || p === "/notices" ? "daily" : "weekly"}</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes}\n</urlset>\n`;
  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, must-revalidate",
      "Vary": "Host, X-Forwarded-Host",
    },
  });
}
