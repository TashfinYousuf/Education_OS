import { ImageResponse } from "next/og";
import { fetchPublicBootstrap } from "@/lib/website-api";

export const runtime = "edge";
export const alt = "School website";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const site = await fetchPublicBootstrap(slug);
  const brand = site?.brand_identity || {};
  const seo = site?.seo_settings || {};
  const name = String(brand.school_name || "School Website");
  const description = String(
    seo.meta_description_en || `Official website of ${name}.`
  );
  const address = String(brand.address || brand.address_bn || "Bangladesh");
  const short = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "S";

  return new ImageResponse(
    (
      <div style={{
        width: "100%", height: "100%", display: "flex", flexDirection: "column",
        justifyContent: "space-between", padding: "64px 76px",
        background: "linear-gradient(135deg, #102D50 0%, #173B67 58%, #245A86 100%)",
        color: "#FFFFFF", fontFamily: "Arial",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{
            width: 92, height: 92, borderRadius: 24, display: "flex",
            alignItems: "center", justifyContent: "center",
            background: "#FFFFFF", color: "#173B67", fontSize: 38, fontWeight: 800,
          }}>{short}</div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 25, color: "#E7EEF6" }}>
            <span>OFFICIAL SCHOOL WEBSITE</span>
            <span style={{ color: "#F4C76A", fontSize: 19 }}>LEARNING • CARE • COMMUNITY</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 1020 }}>
          <div style={{ fontSize: 58, lineHeight: 1.12, fontWeight: 800 }}>{name}</div>
          <div style={{ fontSize: 27, lineHeight: 1.35, color: "#E4EDF7" }}>{description.slice(0, 145)}</div>
        </div>
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          borderTop: "2px solid rgba(255,255,255,.25)", paddingTop: 22,
          fontSize: 23, color: "#F4C76A",
        }}>
          <span>{address.slice(0, 90)}</span>
          <span>ADMISSIONS & INFORMATION</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
