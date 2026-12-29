import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  clearDomainResolveCache,
  encodeDomainRegistryKey,
  encodeSiteSnapshotKey,
  evaluateDomainRoutingDecision,
  extractTrustedRequestHostname,
  invalidateDomainCacheEntry,
  normalizeRequestHostname,
  resolvePublicDomain,
  type ResolvedDomainMetadata,
} from "../lib/tenant-domain.ts";
import {
  clearBootstrapSnapshotCache,
  fetchPublicBootstrap,
} from "../lib/website-api.ts";

const originalFetch = globalThis.fetch;
const originalEdgeConfig = process.env.EDGE_CONFIG;

const VERIFIED_TENANT_A: ResolvedDomainMetadata = {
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
  revocation_version: 1,
  website_slug: "alpha-school",
  website_published: true,
};

const VERIFIED_TENANT_A_WWW: ResolvedDomainMetadata = {
  ...VERIFIED_TENANT_A,
  hostname: "www.alpha-school.example.com",
  domain_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  is_primary: false,
  should_redirect: true,
  canonical_hostname: "alpha-school.example.com",
};

describe("P0 Permanent Domain Resilience, Failover, Concurrency & Tenant Isolation", () => {
  beforeEach(() => {
    clearDomainResolveCache();
    clearBootstrapSnapshotCache();
    delete process.env.EDGE_CONFIG;
    globalThis.fetch = originalFetch;
  });

  afterEach(() => {
    clearDomainResolveCache();
    clearBootstrapSnapshotCache();
    if (originalEdgeConfig === undefined) {
      delete process.env.EDGE_CONFIG;
    } else {
      process.env.EDGE_CONFIG = originalEdgeConfig;
    }
    globalThis.fetch = originalFetch;
  });

  it("1. serves verified domain from durable Edge Registry on cold runtime even when backend is completely down (503)", async () => {
    process.env.EDGE_CONFIG = "https://edge-config.vercel.com/ecfg_test123?token=tok_test";
    let backendCalls = 0;

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("edge-config.vercel.com")) {
        assert.ok(url.includes(encodeDomainRegistryKey("alpha-school.example.com")));
        return new Response(JSON.stringify(VERIFIED_TENANT_A), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      backendCalls += 1;
      return new Response("Backend asleep", { status: 503 });
    }) as typeof fetch;

    const res = await resolvePublicDomain("ALPHA-SCHOOL.EXAMPLE.COM.");
    assert.equal(res.ok, true);
    assert.equal(res.status, 200);
    assert.equal(res.source, "edge_registry");
    assert.equal(res.data?.tenant_id, VERIFIED_TENANT_A.tenant_id);
    assert.equal(res.data?.website_slug, "alpha-school");
    assert.equal(backendCalls, 0, "Cold Vercel runtime must not call Render when Edge Registry has verified mapping");
  });

  it("2. serves warm L1 cache with zero network calls on repeat requests", async () => {
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response(JSON.stringify(VERIFIED_TENANT_A), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const first = await resolvePublicDomain("alpha-school.example.com");
    assert.equal(first.ok, true);
    assert.equal(first.source, "backend_live");
    assert.equal(fetchCalls, 1);

    const second = await resolvePublicDomain("alpha-school.example.com");
    assert.equal(second.ok, true);
    assert.equal(second.source, "l1_cache");
    assert.equal(fetchCalls, 1);
  });

  it("3. fails closed with 404 for unknown domains and NEVER falls back to another tenant", async () => {
    process.env.EDGE_CONFIG = "https://edge-config.vercel.com/ecfg_test123?token=tok_test";
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("edge-config.vercel.com")) {
        return new Response("null", { status: 404 });
      }
      return new Response(JSON.stringify({ detail: "Domain is not verified or registered." }), {
        status: 404,
      });
    }) as typeof fetch;

    const res = await resolvePublicDomain("unknown-attacker-domain.example.org");
    assert.equal(res.ok, false);
    assert.equal(res.status, 404);
    assert.equal(res.data, null);
    assert.equal(res.reason, "not_found");
  });

  it("4. fails closed immediately on revoked domain even if Edge Config has a revoked marker", async () => {
    process.env.EDGE_CONFIG = "https://edge-config.vercel.com/ecfg_test123?token=tok_test";
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("edge-config.vercel.com")) {
        return new Response(
          JSON.stringify({ ...VERIFIED_TENANT_A, status: "revoked" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Should not reach backend for revoked edge record", { status: 500 });
    }) as typeof fetch;

    const res = await resolvePublicDomain("alpha-school.example.com");
    assert.equal(res.ok, false);
    assert.equal(res.status, 404);
    assert.equal(res.reason, "revoked");
    assert.equal(res.data, null);
  });

  it("5. rejects cross-tenant Edge Registry poisoning (hostname mismatch fails closed)", async () => {
    process.env.EDGE_CONFIG = "https://edge-config.vercel.com/ecfg_test123?token=tok_test";
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("edge-config.vercel.com")) {
        // Poisoned record: stored under beta key but hostname claims alpha-school
        return new Response(JSON.stringify(VERIFIED_TENANT_A), { status: 200 });
      }
      return new Response(JSON.stringify({ detail: "Not found" }), { status: 404 });
    }) as typeof fetch;

    const res = await resolvePublicDomain("beta-school.example.com");
    assert.equal(res.ok, false);
    assert.equal(res.status, 404);
    assert.equal(res.data, null);
  });

  it("6. handles apex and www variants with canonical 308 redirect", () => {
    const decision = evaluateDomainRoutingDecision(
      "www.alpha-school.example.com",
      "/admissions",
      "?ref=fb",
      VERIFIED_TENANT_A_WWW
    );
    assert.equal(decision.action, "redirect");
    assert.equal(decision.statusCode, 308);
    assert.equal(decision.targetUrl, "https://alpha-school.example.com/admissions?ref=fb");
  });

  it("7. blocks Host header spoofing and arbitrary X-Forwarded-Host manipulation", () => {
    assert.equal(normalizeRequestHostname("evil.com@alpha-school.example.com"), "");
    assert.equal(normalizeRequestHostname("alpha-school.example.com/../../etc/passwd"), "");
    assert.equal(normalizeRequestHostname("bad host.com"), "");
    assert.equal(normalizeRequestHostname("Alpha-School.Example.COM.:443"), "alpha-school.example.com");

    // Direct verified Host takes precedence over spoofed x-forwarded-host
    assert.equal(
      extractTrustedRequestHostname("alpha-school.example.com", "attacker-spoof.example.net", "alpha-school.example.com"),
      "alpha-school.example.com"
    );
    // Internal proxy host falls back safely to validated x-forwarded-host
    assert.equal(
      extractTrustedRequestHostname("app.vercel.app", "alpha-school.example.com", "app.vercel.app"),
      "alpha-school.example.com"
    );
  });

  it("8. coalesces 50 concurrent cold requests into a single upstream lookup (thundering-herd protection)", async () => {
    let upstreamCalls = 0;
    globalThis.fetch = (async () => {
      upstreamCalls += 1;
      await new Promise((r) => setTimeout(r, 25));
      return new Response(JSON.stringify(VERIFIED_TENANT_A), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const results = await Promise.all(
      Array.from({ length: 50 }, () => resolvePublicDomain("alpha-school.example.com"))
    );

    assert.equal(upstreamCalls, 1, "50 concurrent cold requests must coalesce into 1 upstream call");
    for (const r of results) {
      assert.equal(r.ok, true);
      assert.equal(r.data?.tenant_id, VERIFIED_TENANT_A.tenant_id);
    }
  });

  it("9. invalidates cache entry cleanly and triggers circuit breaker on sustained upstream outage", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response("Upstream down", { status: 503 });
    }) as typeof fetch;

    // 3 consecutive failed domains trip the circuit breaker (2 attempts each = 6 calls)
    const r1 = await resolvePublicDomain("d1.example.com", 500);
    const r2 = await resolvePublicDomain("d2.example.com", 500);
    const r3 = await resolvePublicDomain("d3.example.com", 500);
    assert.equal(r1.status, 503);
    assert.equal(r2.status, 503);
    assert.equal(r3.status, 503);
    const callsBeforeOpen = calls;

    // 4th request while circuit is open skips slow upstream call immediately
    const r4 = await resolvePublicDomain("d4.example.com", 500);
    assert.equal(r4.status, 503);
    assert.equal(r4.attempts, 0);
    assert.equal(calls, callsBeforeOpen);

    invalidateDomainCacheEntry("alpha-school.example.com");
  });

  it("10. serves published site bootstrap snapshot from Edge Config during backend 503 outage without cross-tenant leakage", async () => {
    process.env.EDGE_CONFIG = "https://edge-config.vercel.com/ecfg_test123?token=tok_test";
    const snapshot = {
      slug: "alpha-school",
      is_preview: false,
      theme_config: {},
      brand_identity: { school_name: "Alpha International School" },
      home_sections: {},
      about_sections: {},
      academics_sections: {},
      admission_sections: {},
      seo_settings: {},
    };

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/v1/public/site/bootstrap")) {
        return new Response("Render asleep", { status: 503 });
      }
      if (url.includes(encodeSiteSnapshotKey("alpha-school"))) {
        return new Response(JSON.stringify(snapshot), { status: 200 });
      }
      return new Response("null", { status: 404 });
    }) as typeof fetch;

    const site = await fetchPublicBootstrap("alpha-school");
    assert.ok(site);
    assert.equal(site?.slug, "alpha-school");
    assert.equal(site?.brand_identity?.school_name, "Alpha International School");

    // Different slug with no snapshot must NOT receive alpha-school's snapshot
    await assert.rejects(() => fetchPublicBootstrap("other-school"), /503|HTTP 503|Unable/);
  });

  it("11. verifies proxy.ts strips untrusted inbound x-educationos-* headers and domain-not-found hides internal traces", () => {
    const proxySrc = fs.readFileSync(path.join(process.cwd(), "proxy.ts"), "utf8");
    assert.match(proxySrc, /createSanitizedHeaders/);
    assert.match(proxySrc, /x-educationos-/);
    assert.match(proxySrc, /extractTrustedRequestHostname/);

    const notFoundSrc = fs.readFileSync(path.join(process.cwd(), "app/domain-not-found/page.tsx"), "utf8");
    assert.doesNotMatch(notFoundSrc, /Institution Portal Starting Up/);
    assert.match(notFoundSrc, /Reference:/);
  });
});
