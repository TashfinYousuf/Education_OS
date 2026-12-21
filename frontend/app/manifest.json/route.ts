import { NextResponse } from "next/server";
import { PLATFORM_MANIFEST } from "@/lib/platform-manifest";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(PLATFORM_MANIFEST, {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
    },
  });
}
