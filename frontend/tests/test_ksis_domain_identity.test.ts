import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

describe("KSIS custom-domain brand and PWA isolation", () => {
  it("overrides EducationOS inherited metadata with school identity", () => {
    const source = read("app/school/[slug]/layout.tsx");
    assert.match(source, /metadataBase:/);
    assert.match(source, /manifest:\s*["']\/manifest\.json["']/);
    assert.match(source, /icons:/);
    assert.match(source, /appleWebApp:/);
    assert.match(source, /brand\.school_name/);
    assert.match(source, /openGraph:/);
    assert.match(source, /twitter:/);
  });

  it("serves a tenant-specific web manifest", () => {
    const source = read("app/school/[slug]/manifest.json/route.ts");
    assert.match(source, /fetchPublicBootstrap\(slug\)/);
    assert.match(source, /brand\.school_name/);
    assert.match(source, /brand\.logo_url/);
    assert.match(source, /Cache-Control/);
    assert.match(source, /Vary:\s*["']Host, X-Forwarded-Host["']/);
  });

  it("allows manifest requests to reach custom-domain resolution", () => {
    const proxy = read("proxy.ts");
    assert.match(proxy, /pathname === ["']\/manifest\.json["']/);
    assert.match(proxy, /resolvePublicDomain\(hostname/);
    const domain = read("lib/tenant-domain.ts");
    assert.match(domain, /pathname === ["']\/manifest\.json["']/);
  });

  it("does not register EducationOS service worker or install UI on tenant domains", () => {
    const source = read("components/PWAInstallPrompt.tsx");
    assert.match(source, /platformHosts/);
    assert.match(source, /registerServiceWorker\(\)/);
    assert.match(source, /registration\.unregister\(\)/);
    assert.match(source, /educationos-shell-/);
    assert.match(source, /if \(!isPlatformHost\) return null/);
  });

  it("provides Google Maps directions on the school contact page", () => {
    const source = read("components/school-site/SchoolSubpages.tsx");
    assert.match(source, /Get directions in Google Maps/);
    assert.match(source, /brand\.google_place_id/);
    assert.match(source, /brand\.map_link/);
  });

  it("keeps the inquiry endpoint distinct from formal application submission", () => {
    const source = read("components/school-site/SchoolSubpages.tsx");
    assert.match(source, /Admission Inquiry Form/);
    assert.match(source, /\/api\/v1\/public\/site\/inquiries/);
    const plan = fs.readFileSync(path.resolve(root, "../docs/KSIS_DOMAIN_IDENTITY_ADMISSIONS_GROWTH_PLAN.md"), "utf8");
    assert.match(plan, /Full online admission application/);
    assert.match(plan, /AdmissionLead/);
    assert.match(plan, /AdmissionApplication/);
  });
});
