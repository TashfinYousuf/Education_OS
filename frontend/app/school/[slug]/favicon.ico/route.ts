import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { fetchPublicBootstrap, resolvePublicMediaUrl } from "@/lib/website-api";

export const dynamic = "force-dynamic";

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (char) =>
    ({
      "<": "&lt;",
      ">": "&gt;",
      "&": "&amp;",
      '"': "&quot;",
      "'": "&apos;",
    })[char] || char
  );
}

const SAFE_LOCAL_IMAGE_RE = /^\/images\/[a-z0-9/_-]+\.(?:png|ico|webp)$/i;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const site = await fetchPublicBootstrap(slug);
  if (!site) {
    return new NextResponse(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const brand = (site.brand_identity || {}) as Record<string, string | undefined>;
  const rawIcon = brand.favicon_url || brand.logo_url;
  const resolved = resolvePublicMediaUrl(rawIcon, slug);

  // Serve first-party tenant PNG/ICO directly with HTTP 200 (zero redirect for Google/social crawlers)
  if (resolved && SAFE_LOCAL_IMAGE_RE.test(resolved) && !resolved.includes("..")) {
    try {
      const filePath = path.join(process.cwd(), "public", resolved.replace(/^\/+/, ""));
      const bytes = await readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const contentType =
        ext === ".ico" ? "image/x-icon" : ext === ".webp" ? "image/webp" : "image/png";
      return new NextResponse(bytes, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
          "X-Content-Type-Options": "nosniff",
          Vary: "Host, X-Forwarded-Host",
        },
      });
    } catch {
      // Fall through to SVG monogram if file missing on disk
    }
  }

  if (resolved && /^https:\/\//i.test(resolved)) {
    return NextResponse.redirect(resolved, {
      status: 307,
      headers: {
        "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  // Deterministic SVG monogram fallback for tenants without an uploaded icon
  const name = String(brand.school_name || "School").trim();
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part: string) => part[0])
      .join("")
      .toUpperCase() || "S";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#173B67"/><path d="M12 27 32 12l20 15v24H12z" fill="#fff" opacity=".16"/><text x="32" y="41" text-anchor="middle" font-family="Arial,sans-serif" font-size="22" font-weight="700" fill="#fff">${escapeXml(initials)}</text><circle cx="50" cy="14" r="5" fill="#D9A441"/></svg>`;
  return new NextResponse(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
      Vary: "Host, X-Forwarded-Host",
    },
  });
}
