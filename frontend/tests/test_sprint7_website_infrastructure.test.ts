import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { evaluateDomainRoutingDecision } from "../lib/tenant-domain.ts";
import {
  fetchPublicBootstrap,
  fetchPublicAcademics,
  fetchPublicNotices,
} from "../lib/website-api.ts";

test("Sprint 7.2/7.3: custom domain & platform subdomain rewrite /manifest.webmanifest per tenant", () => {
  const customRes = {
    found: true,
    is_platform_host: false,
    hostname: "alpha.example.bd",
    tenant_id: "00000000-0000-0000-0000-000000000101",
    domain_type: "custom_domain",
    is_primary: true,
    should_redirect: false,
    canonical_hostname: "alpha.example.bd",
    website_slug: "alphaschool",
    website_published: true,
  };
  const customDecision = evaluateDomainRoutingDecision("alpha.example.bd", "/manifest.webmanifest", "", customRes);
  assert.equal(customDecision.action, "rewrite_site");
  assert.equal(customDecision.rewritePath, "/school/alphaschool/manifest.webmanifest");
  assert.equal(customDecision.preventIndexing, false);

  const subRes = {
    ...customRes,
    hostname: "alphaschool.educationosbd.com",
    domain_type: "platform_subdomain",
    is_primary: false,
    canonical_hostname: "alpha.example.bd",
  };
  const subDecision = evaluateDomainRoutingDecision(
    "alphaschool.educationosbd.com",
    "/manifest.webmanifest",
    "",
    subRes
  );
  assert.equal(subDecision.action, "rewrite_site");
  assert.equal(subDecision.rewritePath, "/school/alphaschool/manifest.webmanifest");
  assert.equal(subDecision.preventIndexing, true);
});

test("Sprint 7.5/7.8: proxy and metadata implement strict cache isolation & tenant SEO hooks", () => {
  const proxySrc = fs.readFileSync(path.join(process.cwd(), "proxy.ts"), "utf-8");
  assert.match(proxySrc, /private, no-store, max-age=0/);
  assert.match(proxySrc, /Vary.*Host, X-Forwarded-Host/);
  assert.match(proxySrc, /X-EducationOS-Tenant-Slug/);
  assert.match(proxySrc, /\/manifest\.webmanifest/);

  const layoutSrc = fs.readFileSync(path.join(process.cwd(), "app/school/[slug]/layout.tsx"), "utf-8");
  assert.match(layoutSrc, /google_site_verification/);
  assert.match(layoutSrc, /favicon_url/);
  assert.match(layoutSrc, /apple_touch_icon_url/);
  assert.match(layoutSrc, /manifestHref/);

  const manifestSrc = fs.readFileSync(
    path.join(process.cwd(), "app/school/[slug]/manifest.webmanifest/route.ts"),
    "utf-8"
  );
  assert.match(manifestSrc, /application\/manifest\+json/);
  assert.match(manifestSrc, /school_name/);
  assert.match(manifestSrc, /favicon_url/);
});

test("Sprint 7.8: React.cache SSR request deduplication helpers work safely under Node runner", () => {
  assert.equal(typeof fetchPublicBootstrap, "function");
  assert.equal(typeof fetchPublicAcademics, "function");
  assert.equal(typeof fetchPublicNotices, "function");
});

test("Sprint 7.9/7.10: Platform & School CMS control plane panels expose required Sprint 7 controls", () => {
  const platformSrc = fs.readFileSync(path.join(process.cwd(), "app/dashboard/platform/page.tsx"), "utf-8");
  assert.match(platformSrc, /\/api\/v1\/tenants\/website-registry/);
  assert.match(platformSrc, /\/api\/v1\/tenants\/observability\/websites/);
  assert.match(platformSrc, /\/cache\/invalidate/);
  assert.match(platformSrc, /\/website\?confirmed=true/);

  const domainsPanelSrc = fs.readFileSync(
    path.join(process.cwd(), "components/website-admin/WebsiteDomainsPanel.tsx"),
    "utf-8"
  );
  assert.match(domainsPanelSrc, /\/api\/v1\/domains\/\$\{id\}\/health/);
  assert.match(domainsPanelSrc, /Release Safely/);

  const cmsSrc = fs.readFileSync(path.join(process.cwd(), "app/dashboard/website/page.tsx"), "utf-8");
  assert.match(cmsSrc, /google_site_verification/);
  assert.match(cmsSrc, /\/api\/v1\/website\/admin\/audit-logs/);
  assert.match(cmsSrc, /\/api\/v1\/website\/admin\/media\/usage/);
});
