import { NextResponse } from "next/server";

export const dynamic = "force-static";

export async function GET() {
  return NextResponse.redirect(new URL("/icons/favicon-32x32.png", "https://educationosbd.com"), {
    status: 307,
    headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" },
  });
}
