import { NextResponse } from "next/server";
import { fetchPublicBootstrap } from "@/lib/website-api";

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
  const brand = site.brand_identity || {};
  const theme = site.theme_config || {};
  return NextResponse.json(
    {
      id: "/",
      name: brand.school_name || "School Website",
      short_name: brand.short_code || "School",
      description: site.seo_settings?.meta_description_en || `Official website of ${brand.school_name || "the institution"}.`,
      start_url: "/",
      scope: "/",
      display: "standalone",
      orientation: "portrait-primary",
      background_color: theme.surface_ivory || "#FAF9F5",
      theme_color: theme.primary_navy || "#173B67",
      lang: "bn",
      dir: "ltr",
      categories: ["education"],
      icons: [{ src: "/favicon.ico", sizes: "any", type: "image/svg+xml", purpose: "any" }],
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
