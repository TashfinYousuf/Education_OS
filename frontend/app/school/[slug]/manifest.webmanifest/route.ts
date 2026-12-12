import { NextResponse } from "next/server";
import { fetchPublicBootstrap, resolvePublicMediaUrl } from "@/lib/website-api";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const site = await fetchPublicBootstrap(slug, null);
  if (!site) {
    return NextResponse.json(
      { detail: "Institutional website manifest not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const brand = site.brand_identity || {};
  const theme = site.theme_config || {};
  const schoolName = String(brand.school_name || "Institutional Portal");
  const shortName = String(brand.short_name || schoolName).slice(0, 32);
  const tagline = String(
    brand.tagline_en ||
      site.seo_settings?.meta_description_en ||
      `${schoolName} — Official Institutional Website`
  );
  const themeColor = String(theme.primary_navy || "#173B67");
  const bgColor = String(theme.background_ivory || "#FAF9F5");

  const faviconUrl = resolvePublicMediaUrl(
    brand.favicon_url || brand.logo_url,
    site.slug,
    null
  );
  const appleIconUrl = resolvePublicMediaUrl(
    brand.apple_touch_icon_url || brand.logo_url || brand.favicon_url,
    site.slug,
    null
  );

  const icons: Array<{ src: string; sizes: string; type: string; purpose?: string }> = [];
  if (faviconUrl) {
    icons.push({ src: faviconUrl, sizes: "192x192", type: "image/png", purpose: "any" });
  }
  if (appleIconUrl) {
    icons.push({ src: appleIconUrl, sizes: "512x512", type: "image/png", purpose: "any maskable" });
  }

  const manifest = {
    name: schoolName,
    short_name: shortName,
    description: tagline,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: bgColor,
    theme_color: themeColor,
    icons,
  };

  return NextResponse.json(manifest, {
    status: 200,
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
      Vary: "Host, X-Forwarded-Host",
      "X-EducationOS-Tenant-Slug": site.slug,
    },
  });
}
