import { NextResponse } from "next/server";
import { fetchPublicBootstrap } from "@/lib/website-api";
import { resolvePublicMediaUrl } from "@/lib/website-api";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const site = await fetchPublicBootstrap(slug);
  const brand = (site?.brand_identity || {}) as Record<string, string | undefined>;
  const rawIcon = brand.favicon_url || brand.logo_url;
  const resolved = resolvePublicMediaUrl(rawIcon, slug);

  if (!resolved) {
    return new NextResponse(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const targetUrl = /^https?:\/\//i.test(resolved)
    ? resolved
    : new URL(resolved, request.url).toString();

  return NextResponse.redirect(targetUrl, {
    status: 307,
    headers: {
      "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
