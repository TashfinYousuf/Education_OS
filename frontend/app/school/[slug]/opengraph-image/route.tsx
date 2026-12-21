import { ImageResponse } from "next/og";
import { fetchPublicBootstrapForMetadata, resolvePublicMediaUrl } from "@/lib/website-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function fetchSafeLogoDataUri(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
      if (!res.ok) return null;
      const contentType = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!["image/png", "image/jpeg", "image/jpg"].includes(contentType)) {
        return null;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0 || buf.length > 2 * 1024 * 1024) return null;
      return `data:${contentType === "image/jpg" ? "image/jpeg" : contentType};base64,${buf.toString("base64")}`;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const site = await fetchPublicBootstrapForMetadata(slug);
  const brand = site?.brand_identity || {};
  const name = brand.school_name || "School Website";
  const session = brand.academic_session || "Admissions";
  const phone = brand.primary_phone || "";
  const address = brand.address || brand.address_bn || "";
  const logoSrc = resolvePublicMediaUrl(brand.logo_url, slug);
  const logoDataUri = await fetchSafeLogoDataUri(logoSrc);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(135deg, #102B4C 0%, #173B67 62%, #285C91 100%)",
          color: "#FAF9F5",
          fontFamily: "Arial, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          {logoDataUri ? (
            <img
              src={logoDataUri}
              width={82}
              height={82}
              alt={`${name} logo`}
              style={{
                width: 82,
                height: 82,
                objectFit: "contain",
                borderRadius: 18,
                background: "#FFFFFF",
                padding: 6,
              }}
            />
          ) : (
            <div
              style={{
                width: 82,
                height: 82,
                borderRadius: 41,
                background: "#D9A441",
                color: "#173B67",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 34,
                fontWeight: 900,
              }}
            >
              {(name.match(/[A-Za-z]/g) || ["S", "C"]).slice(0, 2).join("").toUpperCase()}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 22, color: "#F3CF7A", letterSpacing: 4, fontWeight: 700 }}>
              OFFICIAL SCHOOL WEBSITE
            </div>
            <div style={{ fontSize: 30, fontWeight: 800 }}>{name}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 1000 }}>
          <div style={{ display: "flex", fontSize: 25, color: "#F3CF7A", fontWeight: 700 }}>
            {`ADMISSIONS · ${session}`}
          </div>
          <div style={{ fontSize: 58, lineHeight: 1.12, fontWeight: 900 }}>
            A brighter beginning for every child.
          </div>
          <div style={{ fontSize: 25, color: "#E4EDF7" }}>
            Explore programs, campus information and online admission.
          </div>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(255,255,255,0.25)",
            paddingTop: 24,
            fontSize: 21,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span>{address}</span>
            <span>{phone}</span>
          </div>
          <div
            style={{
              background: "#D9A441",
              color: "#173B67",
              padding: "16px 24px",
              borderRadius: 14,
              fontWeight: 800,
            }}
          >
            APPLY ONLINE
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
        Vary: "Host, X-Forwarded-Host",
      },
    }
  );
}
