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
  const brand = site?.brand_identity || {};
  const logo = resolvePublicMediaUrl(
    site?.seo_settings?.og_image_url || brand.logo_url,
    slug
  );

  if (!logo) {
    return new NextResponse(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return NextResponse.redirect(logo, {
    status: 307,
    headers: {
      "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
