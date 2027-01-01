import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  evaluateDomainRoutingDecision,
  isPublicSchoolPath,
  type ResolvedDomainMetadata,
} from "../lib/tenant-domain.ts";

describe("Recruitment & Omnichannel Public Routes and Domain Isolation", () => {
  it("contains all required public careers routes and tenant admin workspace routes on disk", () => {
    const root = path.resolve(process.cwd());
    const requiredFiles = [
      "app/school/[slug]/careers/page.tsx",
      "app/school/[slug]/careers/submit-cv/page.tsx",
      "app/school/[slug]/careers/application-success/page.tsx",
      "app/school/[slug]/careers/[jobSlug]/page.tsx",
      "app/school/[slug]/careers/[jobSlug]/apply/page.tsx",
      "app/dashboard/recruitment/page.tsx",
      "app/dashboard/omnichannel/page.tsx",
      "components/school-site/SchoolCareersViews.tsx",
      "lib/recruitment-api.ts",
    ];
    for (const rel of requiredFiles) {
      assert.equal(fs.existsSync(path.join(root, rel)), true, `Missing required file: ${rel}`);
    }
  });

  it("allows valid public career paths while strictly blocking path traversal and platform routes", () => {
    assert.equal(isPublicSchoolPath("/careers"), true);
    assert.equal(isPublicSchoolPath("/careers/submit-cv"), true);
    assert.equal(isPublicSchoolPath("/careers/application-success"), true);
    assert.equal(isPublicSchoolPath("/careers/primary-english-teacher"), true);
    assert.equal(isPublicSchoolPath("/careers/primary-english-teacher/apply"), true);

    // Must block traversal, invalid segments, and platform-only routes
    assert.equal(isPublicSchoolPath("/careers/../pricing"), false);
    assert.equal(isPublicSchoolPath("/careers/foo/bar/baz"), false);
    assert.equal(isPublicSchoolPath("/careers/UPPERCASE"), false);
    assert.equal(isPublicSchoolPath("/pricing"), false);
    assert.equal(isPublicSchoolPath("/dashboard"), false);
    assert.equal(isPublicSchoolPath("/dashboard/recruitment"), false);
  });

  it("rewrites verified custom-domain career routes to the tenant slug without leaking platform pages", () => {
    const resolved: ResolvedDomainMetadata = {
      found: true,
      is_platform_host: false,
      hostname: "alpha.example.edu.bd",
      canonical_hostname: "alpha.example.edu.bd",
      domain_type: "custom_domain",
      website_slug: "alpha-school",
      website_published: true,
    };

    const listDecision = evaluateDomainRoutingDecision("alpha.example.edu.bd", "/careers", "", resolved);
    assert.equal(listDecision.action, "rewrite_site");
    assert.equal(listDecision.rewritePath, "/school/alpha-school/careers");

    const applyDecision = evaluateDomainRoutingDecision(
      "alpha.example.edu.bd",
      "/careers/math-teacher/apply",
      "",
      resolved
    );
    assert.equal(applyDecision.action, "rewrite_site");
    assert.equal(applyDecision.rewritePath, "/school/alpha-school/careers/math-teacher/apply");

    const blockedPlatform = evaluateDomainRoutingDecision("alpha.example.edu.bd", "/pricing", "", resolved);
    assert.equal(blockedPlatform.action, "not_found");
  });
});
