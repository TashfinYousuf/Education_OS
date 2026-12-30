import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

describe("KSIS tenant identity isolation and admission conversion safeguards", () => {
  it("overrides platform metadata with school identity and share metadata", () => {
    const source = read("app/school/[slug]/layout.tsx");
    assert.match(source, /metadataBase:/);
    assert.match(source, /manifest:\s*"\/manifest\.json"/);
    assert.match(source, /icons:/);
    assert.match(source, /appleWebApp:/);
    assert.match(source, /openGraph:/);
    assert.match(source, /opengraph-image/);
    assert.match(source, /twitter:/);
    assert.match(source, /logoSrc/);
  });

  it("keeps EducationOS service worker registration off custom school domains", () => {
    const source = read("components/PWAInstallPrompt.tsx");
    assert.match(source, /isPlatformHost/);
    assert.match(source, /getRegistrations/);
    assert.match(source, /registration\.unregister\(\)/);
    assert.match(source, /educationos-shell-/);
    assert.match(source, /educationos-static-/);
    assert.match(source, /if \(!isPlatformHost\) return null/);
  });

  it("routes tenant manifest requests through host resolution", () => {
    const proxy = read("proxy.ts");
    const domain = read("lib/tenant-domain.ts");
    const manifest = read("app/school/[slug]/manifest.json/route.ts");
    assert.match(proxy, /pathname === "\/manifest\.json"/);
    assert.match(domain, /pathname === "\/manifest\.json"/);
    assert.match(manifest, /fetchPublicBootstrap\(slug\)/);
    assert.match(manifest, /brand\.school_name/);
    assert.match(manifest, /Cache-Control/);
  });

  it("provides a safe Google Maps fallback without inventing coordinates", () => {
    const source = read("components/school-site/SchoolSiteShell.tsx");
    assert.match(source, /brand\.google_place_id/);
    assert.match(source, /brand\.address_bn/);
    assert.match(source, /google\.com\/maps\/search/);
    assert.match(source, /sanitizeSafeHttpUrl\(brand\.map_link\)/);
    assert.match(source, /encodeURIComponent\(brand\.address \|\| brand\.address_bn/);
    assert.match(source, /aria-label="Open school location in Google Maps"/);
  });

  it("keeps current inquiry explicitly separate from formal admission application", () => {
    const source = read("components/school-site/SchoolSubpages.tsx");
    assert.match(source, /Admission Inquiry Form/);
    assert.match(source, /Admission Inquiry Received/);
    assert.match(source, /\/api\/v1\/public\/site\/inquiries/);
    assert.match(source, /not a finalized admission/);
  });
});
