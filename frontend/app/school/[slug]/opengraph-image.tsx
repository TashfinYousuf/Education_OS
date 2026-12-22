import { ImageResponse } from "next/og";
import { fetchPublicBootstrapForMetadata } from "@/lib/website-api";

export const runtime = "nodejs";
export const alt = "Institution website preview";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const site = await fetchPublicBootstrapForMetadata(slug);
  const brand = site?.brand_identity || {};
  const theme = site?.theme_config || {};
  const name = String(brand.school_name || "School Website");
  const tagline = String(brand.tagline || "Official institutional website");
  const address = String(brand.address || brand.address_bn || "");
  const session = String(brand.academic_session || "");
  const classes = String(brand.admission_classes || "");
  const navy = /^#[0-9a-fA-F]{6}$/.test(String(theme.primary_navy || "")) ? String(theme.primary_navy) : "#173B67";
  const gold = /^#[0-9a-fA-F]{6}$/.test(String(theme.accent_gold || "")) ? String(theme.accent_gold) : "#D9A441";
  const initials = String(brand.short_code || name.split(/\s+/).map((part) => part[0] || "").join("").slice(0, 4)).toUpperCase();

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: navy,
          color: "#FFFFFF",
          padding: "64px 76px",
          fontFamily: "Arial, sans-serif",
          position: "relative",
        }}
      >
        <div style={{ position: "absolute", right: -100, top: -180, width: 560, height: 560, borderRadius: 280, border: `3px solid ${gold}`, opacity: 0.35 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ width: 104, height: 104, borderRadius: 24, background: "#FFFFFF", color: navy, border: `6px solid ${gold}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30, fontWeight: 800 }}>
            {initials}
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 23, color: "#E7EDF5" }}>
            <span>OFFICIAL WEBSITE</span>
            <span style={{ color: gold, fontSize: 18, marginTop: 8 }}>INSTITUTIONAL INFORMATION &amp; ADMISSIONS</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 1000 }}>
          <div style={{ fontSize: 58, fontWeight: 800, lineHeight: 1.12, letterSpacing: -1 }}>{name}</div>
          <div style={{ fontSize: 27, color: "#E7EDF5", marginTop: 22 }}>{tagline}</div>
          {address ? <div style={{ fontSize: 21, color: "#D5DFEA", marginTop: 20 }}>{address}</div> : null}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: `2px solid ${gold}`, paddingTop: 24, fontSize: 21 }}>
          <span>{session ? `Academic Session ${session}` : "Official School Information"}</span>
          <span>{classes}</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
