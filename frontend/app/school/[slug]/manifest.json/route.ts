import { NextResponse } from "next/server";
import { fetchPublicBootstrap } from "@/lib/website-api";
import { resolvePublicMediaUrl } from "@/lib/website-api";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const site = await fetchPublicBootstrap(slug);

  if (!site) {
    return NextResponse.json(
      { error: "Institution website not found" },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const brand = (site.brand_identity || {}) as Record<string, string | undefined>;
  const theme = site.theme_config || {};
  const logo = resolvePublicMediaUrl(brand.logo_url, slug);
  const appleIcon = resolvePublicMediaUrl(brand.apple_touch_icon_url, slug);
  const icons = [
    ...(logo
      ? [
          { src: logo, sizes: "512x512", type: "image/png", purpose: "any" },
          { src: logo, sizes: "512x512", type: "image/png", purpose: "maskable" },
        ]
      : []),
    ...(appleIcon ? [{ src: appleIcon, sizes: "180x180", type: "image/png", purpose: "any" }] : []),
    { src: "/favicon.ico", sizes: "any", purpose: "any" },
  ];

  return NextResponse.json(
    {
      id: "/",
      name: brand.school_name || "School Website",
      short_name: brand.short_code || brand.school_name || "School",
      description:
        site.seo_settings?.meta_description_en ||
        `Official website of ${brand.school_name || "the institution"}.`,
      start_url: "/",
      scope: "/",
      display: "standalone",
      orientation: "portrait-primary",
      background_color: theme.surface_ivory || "#FAF9F5",
      theme_color: theme.primary_navy || "#173B67",
      lang: "bn",
      dir: "ltr",
      categories: ["education"],
      icons,
    },
    {
      headers: {
        "Content-Type": "application/manifest+json; charset=utf-8",
        "Cache-Control": "private, no-store, max-age=0",
        Vary: "Host, X-Forwarded-Host",
      },
    }
  );
}
