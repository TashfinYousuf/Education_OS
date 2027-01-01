// frontend/tests/test_multi_tenant_domains.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import nextConfig from "../next.config.ts";

import { resolveApiUrl } from "../lib/api-client.ts";
import {
  buildDomainCacheKey,
  clearDomainResolveCache,
  deriveCustomDomainUiStatus,
  evaluateDomainRoutingDecision,
  extractPlatformSubdomainSlug,
  isPlatformControlHost,
  isValidCanonicalRedirectTarget,
  normalizeRequestHostname,
  PUBLIC_SCHOOL_PATHS,
  resolvePublicDomain,
} from "../lib/tenant-domain.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, "..");

describe("Multi-Tenant Domain Resolution & Env Consolidation", () => {
  it("scopes legacy /privacy and /terms redirects to EducationOS platform hosts only", async () => {
    const redirects = await nextConfig.redirects?.();
    assert.ok(Array.isArray(redirects));
    for (const [source, destination] of [
      ["/privacy", "/legal/privacy"],
      ["/terms", "/legal/terms"],
    ]) {
      const rule = redirects.find((entry) => entry.source === source && entry.destination === destination);
      assert.ok(rule, `Expected platform alias redirect for ${source}`);
      assert.ok(
        rule.has?.some((condition) =>
          condition.type === "host" &&
          condition.value === "^(?:www\\.)?educationosbd\\.com$"
        ),
        `${source} redirect must be restricted to educationosbd.com and www.educationosbd.com`
      );
    }
  });

  it("normalizes request hostnames and detects platform control vs school hosts", () => {
    assert.equal(normalizeRequestHostname("WWW.EducationOSBD.com:443."), "www.educationosbd.com");
    assert.equal(normalizeRequestHostname("kids-shine.educationosbd.com:3000"), "kids-shine.educationosbd.com");

    assert.equal(isPlatformControlHost("educationosbd.com"), true);
    assert.equal(isPlatformControlHost("www.educationosbd.com"), true);
    assert.equal(isPlatformControlHost("hrtlabs.educationosbd.com"), true);
    assert.equal(isPlatformControlHost("school-os.vercel.app"), true);
    assert.equal(isPlatformControlHost("kids-shine.educationosbd.com"), false);
    assert.equal(isPlatformControlHost("kidsshinebd.com"), false);
  });

  it("extracts valid school subdomain slugs while blocking reserved platform subdomains", () => {
    assert.equal(extractPlatformSubdomainSlug("kids-shine.educationosbd.com"), "kids-shine");
    assert.equal(extractPlatformSubdomainSlug("abc.educationosbd.com"), "abc");
    assert.equal(extractPlatformSubdomainSlug("www.educationosbd.com"), null);
    assert.equal(extractPlatformSubdomainSlug("api.educationosbd.com"), null);
    assert.equal(extractPlatformSubdomainSlug("hrtlabs.educationosbd.com"), null);
    assert.equal(extractPlatformSubdomainSlug("a.b.educationosbd.com"), null);
    assert.equal(extractPlatformSubdomainSlug("kidsshinebd.com"), null);
  });

  it("validates canonical redirect targets against open redirects", () => {
    assert.equal(isValidCanonicalRedirectTarget("kids-shine.educationosbd.com", "www.kidsshinebd.com"), true);
    assert.equal(isValidCanonicalRedirectTarget("kidsshinebd.com", "kidsshinebd.com"), false);
    assert.equal(isValidCanonicalRedirectTarget("kids-shine.educationosbd.com", "evil.com/phish"), false);
    assert.equal(isValidCanonicalRedirectTarget("kids-shine.educationosbd.com", "evil.com@good.com"), false);
  });

  it("generates isolated host-scoped cache keys", () => {
    const k1 = buildDomainCacheKey("kids-shine.educationosbd.com", "portal");
    const k2 = buildDomainCacheKey("abc.educationosbd.com", "portal");
    assert.notEqual(k1, k2);
    assert.ok(k1.includes("kids-shine.educationosbd.com"));
  });

  it("routes all frontend API calls through centralized resolveApiUrl without NEXT_API_URL or hardcoded IPs", () => {
    const url1 = resolveApiUrl("/api/v1/domains/resolve?hostname=kidsshinebd.com");
    assert.ok(url1.endsWith("/api/v1/domains/resolve?hostname=kidsshinebd.com"));
    assert.ok(!url1.includes("/api/v1/api/v1"));

    // Verify no page or component directly duplicates process.env.NEXT_PUBLIC_API_URL
    const checkDirs = [path.join(frontendRoot, "app"), path.join(frontendRoot, "components")];
    const directHits: string[] = [];
    function scan(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) scan(full);
        else if (/\.(ts|tsx)$/.test(entry.name)) {
          const txt = fs.readFileSync(full, "utf-8");
          if (txt.includes("NEXT_PUBLIC_API_URL") || txt.includes("NEXT_API_URL")) {
            directHits.push(path.relative(frontendRoot, full));
          }
        }
      }
    }
    checkDirs.forEach(scan);
    assert.deepEqual(directHits, []);
  });

  it("includes required domain routing proxy, portal, not-found page, and settings panel", () => {
    const required = [
      "proxy.ts",
      "lib/tenant-domain.ts",
      "app/portal/page.tsx",
      "app/domain-not-found/page.tsx",
      "components/settings/DomainManagementPanel.tsx",
      "components/website-admin/WebsiteDomainsPanel.tsx",
    ];
    for (const rel of required) {
      assert.ok(fs.existsSync(path.join(frontendRoot, rel)), `Missing ${rel}`);
    }
    const proxySrc = fs.readFileSync(path.join(frontendRoot, "proxy.ts"), "utf-8");
    assert.ok(proxySrc.includes("export async function proxy("));
    assert.ok(!fs.existsSync(path.join(frontendRoot, "middleware.ts")));
  });

  it("keeps platform subdomain active while redirecting www custom alias and preventing duplicate SEO indexing", () => {
    assert.equal(PUBLIC_SCHOOL_PATHS.has("/fee-structure"), true);
    assert.equal(PUBLIC_SCHOOL_PATHS.has("/parent-portal"), true);

    const wwwDecision = evaluateDomainRoutingDecision("www.school-a.com", "/academics", "?tab=1", {
      found: true,
      tenant_id: "t-a",
      school_name: "School A",
      hostname: "www.school-a.com",
      canonical_hostname: "school-a.com",
      domain_type: "custom_domain",
      should_redirect: true,
      website_slug: "school-a",
      website_published: true,
    });
    assert.equal(wwwDecision.action, "redirect");
    assert.equal(wwwDecision.statusCode, 308);
    assert.equal(wwwDecision.targetUrl, "https://school-a.com/academics?tab=1");

    const subDecision = evaluateDomainRoutingDecision("school-a.educationosbd.com", "/fee-structure", "", {
      found: true,
      tenant_id: "t-a",
      school_name: "School A",
      hostname: "school-a.educationosbd.com",
      canonical_hostname: "school-a.com",
      domain_type: "platform_subdomain",
      should_redirect: false,
      website_slug: "school-a",
      website_published: true,
    });
    assert.equal(subDecision.action, "rewrite_site");
    assert.equal(subDecision.rewritePath, "/school/school-a/fee-structure");
    assert.equal(subDecision.canonicalHost, "school-a.com");
    assert.equal(subDecision.preventIndexing, true);

    const primaryDecision = evaluateDomainRoutingDecision("school-a.com", "/", "", {
      found: true,
      tenant_id: "t-a",
      school_name: "School A",
      hostname: "school-a.com",
      canonical_hostname: "school-a.com",
      domain_type: "custom_domain",
      should_redirect: false,
      website_slug: "school-a",
      website_published: true,
    });
    assert.equal(primaryDecision.action, "rewrite_site");
    assert.equal(primaryDecision.rewritePath, "/school/school-a");
    assert.equal(primaryDecision.preventIndexing, false);
  });

  it("allows authorized draft preview on custom domain and subdomain even before publish", () => {
    const unpublishedNoToken = evaluateDomainRoutingDecision(
      "school-a.educationosbd.com",
      "/",
      "",
      {
        found: true,
        is_platform_host: false,
        tenant_id: "t-a",
        hostname: "school-a.educationosbd.com",
        domain_type: "platform_subdomain",
        website_slug: "school-a",
        website_published: false,
      },
      false
    );
    assert.equal(unpublishedNoToken.action, "rewrite_portal");

    const unpublishedWithToken = evaluateDomainRoutingDecision(
      "school-a.educationosbd.com",
      "/fee-structure",
      "?preview_token=signed",
      {
        found: true,
        is_platform_host: false,
        tenant_id: "t-a",
        hostname: "school-a.educationosbd.com",
        domain_type: "platform_subdomain",
        website_slug: "school-a",
        website_published: false,
      },
      true
    );
    assert.equal(unpublishedWithToken.action, "rewrite_site");
    assert.equal(unpublishedWithToken.rewritePath, "/school/school-a/fee-structure");
  });

  it("maps custom domain states across all six required UI statuses", () => {
    assert.equal(deriveCustomDomainUiStatus([]), "Not Connected");
    assert.equal(
      deriveCustomDomainUiStatus([
        { domain: "school-a.com", verification_status: "pending", ssl_status: "pending", status: "pending", last_checked_at: null },
      ]),
      "Verification Required"
    );
    assert.equal(
      deriveCustomDomainUiStatus([
        { domain: "school-a.com", verification_status: "pending", ssl_status: "pending", status: "pending", last_checked_at: "2026-12-06T00:00:00Z" },
      ]),
      "Pending DNS"
    );
    assert.equal(
      deriveCustomDomainUiStatus([
        { domain: "school-a.com", verification_status: "verified", ssl_status: "pending", status: "active" },
      ]),
      "SSL Pending"
    );
    assert.equal(
      deriveCustomDomainUiStatus([
        { domain: "school-a.com", verification_status: "verified", ssl_status: "active", status: "active" },
      ]),
      "Active"
    );
    assert.equal(
      deriveCustomDomainUiStatus([
        { domain: "school-a.com", verification_status: "expired", ssl_status: "failed", status: "failed", last_error: "DNS mismatch" },
      ]),
      "Configuration Error"
    );
  });

  it("routes /sitemap.xml and /robots.txt to tenant-isolated school handlers with alias canonicalization", () => {
    for (const rel of [
      "app/school/[slug]/sitemap.xml/route.ts",
      "app/school/[slug]/robots.txt/route.ts",
      "lib/school-metadata.ts",
    ]) {
      assert.ok(fs.existsSync(path.join(frontendRoot, rel)), `Missing ${rel}`);
    }

    const wwwSitemap = evaluateDomainRoutingDecision("www.school-a.com", "/sitemap.xml", "", {
      found: true,
      is_platform_host: false,
      tenant_id: "t-a",
      hostname: "www.school-a.com",
      canonical_hostname: "school-a.com",
      domain_type: "custom_domain",
      should_redirect: true,
      website_slug: "school-a",
      website_published: true,
    });
    assert.equal(wwwSitemap.action, "redirect");
    assert.equal(wwwSitemap.statusCode, 308);
    assert.equal(wwwSitemap.targetUrl, "https://school-a.com/sitemap.xml");

    const primarySitemap = evaluateDomainRoutingDecision("school-a.com", "/sitemap.xml", "", {
      found: true,
      is_platform_host: false,
      tenant_id: "t-a",
      hostname: "school-a.com",
      canonical_hostname: "school-a.com",
      domain_type: "custom_domain",
      should_redirect: false,
      website_slug: "school-a",
      website_published: true,
    });
    assert.equal(primarySitemap.action, "rewrite_site");
    assert.equal(primarySitemap.rewritePath, "/school/school-a/sitemap.xml");
    assert.equal(primarySitemap.preventIndexing, false);

    const subRobots = evaluateDomainRoutingDecision("school-a.educationosbd.com", "/robots.txt", "", {
      found: true,
      is_platform_host: false,
      tenant_id: "t-a",
      hostname: "school-a.educationosbd.com",
      canonical_hostname: "school-a.com",
      domain_type: "platform_subdomain",
      should_redirect: false,
      website_slug: "school-a",
      website_published: true,
    });
    assert.equal(subRobots.action, "rewrite_site");
    assert.equal(subRobots.rewritePath, "/school/school-a/robots.txt");
    assert.equal(subRobots.preventIndexing, true);

    const adminRoot = evaluateDomainRoutingDecision("admin.school-a.com", "/", "", {
      found: true,
      is_platform_host: false,
      tenant_id: "t-a",
      hostname: "admin.school-a.com",
      canonical_hostname: "school-a.com",
      domain_type: "custom_domain",
      should_redirect: true,
      website_slug: "school-a",
      website_published: true,
    });
    assert.equal(adminRoot.action, "redirect_admin_login");
    assert.equal(adminRoot.statusCode, 307);
    assert.equal(adminRoot.preventIndexing, true);

    const adminLogin = evaluateDomainRoutingDecision("admin.school-a.com", "/login", "?tab=staff", {
      found: true,
      is_platform_host: false,
      tenant_id: "t-a",
      hostname: "admin.school-a.com",
      canonical_hostname: "school-a.com",
      domain_type: "custom_domain",
      should_redirect: true,
      website_slug: "school-a",
      website_published: true,
    });
    assert.equal(adminLogin.action, "next");
    assert.equal(adminLogin.preventIndexing, true);
  });

  it("caches verified domains, retries transient 5xx once, never caches 404, and separates 503 from 404", async () => {
    clearDomainResolveCache();
    const origFetch = globalThis.fetch;
    let calls = 0;

    try {
      // 1. Transient 503 on first call, then 200 on retry -> succeeds and caches positive result
      globalThis.fetch = (async () => {
        calls += 1;
        if (calls === 1) {
          return new Response("warming up", { status: 503 });
        }
        return new Response(
          JSON.stringify({
            found: true,
            is_platform_host: false,
            hostname: "kidsshinebd.com",
            tenant_id: "t-ksis",
            website_slug: "kidsshine",
            website_published: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }) as typeof fetch;

      const r1 = await resolvePublicDomain("kidsshinebd.com", 2000);
      assert.equal(r1.ok, true);
      assert.equal(r1.status, 200);
      assert.equal(r1.data?.website_slug, "kidsshine");
      assert.equal(calls, 2);

      // 2. Subsequent lookup served from positive cache without hitting backend again
      const r2 = await resolvePublicDomain("kidsshinebd.com", 2000);
      assert.equal(r2.ok, true);
      assert.equal(calls, 2);

      // 3. Explicit 404 is never retried and never cached
      clearDomainResolveCache();
      let missCalls = 0;
      globalThis.fetch = (async () => {
        missCalls += 1;
        return new Response(JSON.stringify({ detail: "Domain is not verified or registered." }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }) as typeof fetch;

      const r404 = await resolvePublicDomain("unknown.example.com", 2000);
      assert.equal(r404.ok, false);
      assert.equal(r404.status, 404);
      assert.equal(missCalls, 1);
    } finally {
      globalThis.fetch = origFetch;
      clearDomainResolveCache();
    }

    const proxySrc = fs.readFileSync(path.join(frontendRoot, "proxy.ts"), "utf-8");
    assert.ok(proxySrc.includes('unavailableUrl.searchParams.set("reason", "unavailable")'));
    const notFoundSrc = fs.readFileSync(path.join(frontendRoot, "app/domain-not-found/page.tsx"), "utf-8");
    assert.ok(notFoundSrc.includes("HTTP 503"));
    assert.ok(notFoundSrc.includes("Service Temporarily Unavailable"));
    assert.ok(notFoundSrc.includes("Reference:"));
  });
});



describe("HRT Labs platform-owned host isolation", () => {
  it("keeps the HRT host reserved and separate from tenant slug resolution", () => {
    assert.equal(isPlatformControlHost("hrtlabs.educationosbd.com"), true);
    assert.equal(extractPlatformSubdomainSlug("hrtlabs.educationosbd.com"), null);
  });

  it("rewrites only the exact HRT host in the edge proxy", () => {
    const proxySource = fs.readFileSync(path.join(frontendRoot, "proxy.ts"), "utf8");
    assert.ok(proxySource.includes('hostname === "hrtlabs.educationosbd.com"'));
    assert.ok(proxySource.includes('pathname === "/" ? "/hrt-labs"'));
    assert.ok(!proxySource.includes("\\n  // HRT Labs is a platform-owned"));
  });
});
