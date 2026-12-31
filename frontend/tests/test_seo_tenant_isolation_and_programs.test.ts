import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  INDEXABLE_SCHOOL_SITEMAP_PATHS,
  evaluateDomainRoutingDecision,
  type ResolvedDomainMetadata,
} from "../lib/tenant-domain.ts";
import {
  PublicSiteFetchError,
  fetchOptionalPublicSection,
} from "../lib/website-api.ts";
import platformSitemap from "../app/sitemap.ts";

const TENANT_HOST: ResolvedDomainMetadata = {
  found: true,
  is_platform_host: false,
  hostname: "alpha-school.example.com",
  tenant_id: "11111111-1111-4111-8111-111111111111",
  domain_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  domain_type: "custom_domain",
  is_primary: true,
  should_redirect: false,
  canonical_hostname: "alpha-school.example.com",
  status: "active",
  website_slug: "alpha-school",
  website_published: true,
};

describe("OpenSEO Remediation: /programs 500, Tenant Route Isolation, Canonical & Sitemap", () => {
  it("1. blocks platform-only routes on verified custom tenant domains with HTTP 404", () => {
    const blockedPlatformRoutes = [
      "/pricing",
      "/features",
      "/login",
      "/onboard",
      "/dashboard",
      "/help",
      "/security",
      "/solutions",
      "/technology",
      "/docs",
      "/support",
      "/mission",
      "/legal/privacy",
    ];
    for (const route of blockedPlatformRoutes) {
      const decision = evaluateDomainRoutingDecision(
        "alpha-school.example.com",
        route,
        "",
        TENANT_HOST
      );
      assert.equal(
        decision.action,
        "not_found",
        `Platform route ${route} must NOT leak onto custom tenant domains`
      );
      assert.equal(decision.statusCode, 404);
      assert.equal(decision.preventIndexing, true);
    }
  });

  it("2. allows verified PUBLIC_SCHOOL_PATHS including /programs on custom tenant domains", () => {
    for (const route of ["/", "/about", "/academics", "/programs", "/admissions", "/contact"]) {
      const decision = evaluateDomainRoutingDecision(
        "alpha-school.example.com",
        route,
        "",
        TENANT_HOST
      );
      assert.equal(decision.action, "rewrite_site");
      assert.equal(decision.canonicalHost, "alpha-school.example.com");
      assert.equal(decision.preventIndexing, false);
    }
  });

  it("3. strips query parameters from school subpaths and sets tenant-scoped metadataBase", () => {
    const metaSrc = fs.readFileSync(path.join(process.cwd(), "lib/school-metadata.ts"), "utf8");
    assert.match(metaSrc, /split\("\?"\)/);
    assert.match(metaSrc, /metadataBase:\s*canonicalDomain/);
    assert.match(metaSrc, /subpath === "\/parent-portal"/);
  });

  it("4. keeps tenant sitemap strictly to published indexable school routes (no portal/login/opengraph-image)", () => {
    assert.equal(INDEXABLE_SCHOOL_SITEMAP_PATHS.has("/programs"), true);
    assert.equal(INDEXABLE_SCHOOL_SITEMAP_PATHS.has("/admissions"), true);
    assert.equal(INDEXABLE_SCHOOL_SITEMAP_PATHS.has("/opengraph-image"), false);
    assert.equal(INDEXABLE_SCHOOL_SITEMAP_PATHS.has("/parent-portal"), false);
    assert.equal(INDEXABLE_SCHOOL_SITEMAP_PATHS.has("/login"), false);
    assert.equal(INDEXABLE_SCHOOL_SITEMAP_PATHS.has("/pricing"), false);
  });

  it("5. EducationOS sitemap uses educationosbd.com and excludes noindex auth/onboarding routes", () => {
    const entries = platformSitemap();
    assert.ok(entries.length >= 20);
    for (const e of entries) {
      assert.ok(e.url.startsWith("https://educationosbd.com"), `Unexpected sitemap host: ${e.url}`);
      assert.ok(!e.url.endsWith("/login"), "Login must not be in platform sitemap");
      assert.ok(!e.url.endsWith("/onboard"), "Onboard must not be in platform sitemap");
    }
  });

  it("6. root layout.tsx does NOT set a global EducationOS canonical that leaks to subpages or tenants", () => {
    const rootLayout = fs.readFileSync(path.join(process.cwd(), "app/layout.tsx"), "utf8");
    assert.doesNotMatch(rootLayout, /alternates:\s*\{\s*canonical:/);
  });

  it("7. EducationOS pricing page has an H1 and key marketing routes define unique canonical metadata", () => {
    const pricingPage = fs.readFileSync(path.join(process.cwd(), "app/pricing/page.tsx"), "utf8");
    assert.match(pricingPage, /<h1[\s>]/);

    for (const seg of ["pricing", "features", "security", "support", "about", "contact"]) {
      const layoutSrc = fs.readFileSync(path.join(process.cwd(), `app/${seg}/layout.tsx`), "utf8");
      assert.match(layoutSrc, new RegExp(`https://educationosbd\\.com/${seg}`));
    }

    const solutionsLayout = fs.readFileSync(path.join(process.cwd(), "app/solutions/layout.tsx"), "utf8");
    assert.doesNotMatch(solutionsLayout, /alternates:\\s*\\{\\s*canonical:/,
      "The shared solutions layout must not force the /solutions canonical onto child routes.");

    for (const seg of ["schools", "colleges", "academies"]) {
      const pageSrc = fs.readFileSync(path.join(process.cwd(), `app/solutions/${seg}/page.tsx`), "utf8");
      assert.match(pageSrc, new RegExp(`https://educationosbd\\.com/solutions/${seg}`));
    }

    for (const priv of ["login", "onboard", "portal", "activate", "forgot-password", "reset-password"]) {
      const layoutSrc = fs.readFileSync(path.join(process.cwd(), `app/${priv}/layout.tsx`), "utf8");
      assert.match(layoutSrc, /index:\s*false/);
    }
  });

  it("8. fetchOptionalPublicSection degrades gracefully on 5xx outage without swallowing 401/403/404", async () => {
    const ok = await fetchOptionalPublicSection(async () => ({ items: [1] }), "test.ok");
    assert.equal(ok.degraded, false);
    assert.deepEqual(ok.data, { items: [1] });

    const empty = await fetchOptionalPublicSection(async () => null, "test.empty");
    assert.equal(empty.degraded, false);
    assert.equal(empty.data, null);

    const outage = await fetchOptionalPublicSection(async () => {
      throw new PublicSiteFetchError(503, "UPSTREAM_UNREACHABLE", "Backend down", "/academics");
    }, "test.503");
    assert.equal(outage.degraded, true);
    assert.equal(outage.data, null);

    await assert.rejects(
      () =>
        fetchOptionalPublicSection(async () => {
          throw new PublicSiteFetchError(403, "FORBIDDEN", "Auth error", "/academics");
        }, "test.403"),
      /Auth error/
    );
  });
});
