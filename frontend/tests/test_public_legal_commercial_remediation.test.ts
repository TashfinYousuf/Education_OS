import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  IS_OWNER_APPROVED,
  PRICING_GOVERNANCE,
  calculateStudentCharge,
  calculateDynamicQuote,
} from "../lib/plans.ts";
import {
  LEGAL_GOVERNANCE,
  LEGAL_POLICIES,
  areAllLegalPoliciesPublished,
} from "../lib/legal-policies.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, "..");

describe("Production Remediation: Commercial Pricing, Marketing Claims & Legal Governance", () => {
  it("keeps commercial governance honest while IS_OWNER_APPROVED is false", () => {
    assert.equal(IS_OWNER_APPROVED, false);
    assert.equal(PRICING_GOVERNANCE.isOwnerApproved, false);
    assert.equal(PRICING_GOVERNANCE.status, "PENDING_OWNER_APPROVAL");
  });

  it("matches backend PricingEngine graduated tiers, module dedupe, 15% annual discount, and pilot 0 BDT", () => {
    assert.equal(calculateStudentCharge(0), 0);
    assert.equal(calculateStudentCharge(150), 1800);
    assert.equal(calculateStudentCharge(300), 3600);
    assert.equal(calculateStudentCharge(301), 3610);
    assert.equal(calculateStudentCharge(800), 8600);
    assert.equal(calculateStudentCharge(1000), 10200);

    // Duplicate modules must be deduplicated cleanly like backend dict.fromkeys
    const q = calculateDynamicQuote({
      institutionType: "school",
      studentCount: 250,
      selectedModules: ["module_ai_assistant", "module_ai_assistant", "module_advanced_finance"],
      add_ons: { sms_bundle_500: 1 },
      billingCycle: "annual",
    });
    // Base 1500 + Students 3000 + Modules 2000 + Addons 175 = 6675 monthly gross
    assert.equal(q.monthlyGrossBdt, 6675);
    assert.equal(q.discountPercent, 15);
    // 6675 * 12 = 80100; 15% = 12015; net annual = 68085
    assert.equal(q.discountAmountBdt, 12015);
    assert.equal(q.totalDueBdt, 68085);
    assert.equal(q.monthlyNetBdt, 5673.75);

    const pilot = calculateDynamicQuote({
      institutionType: "school",
      studentCount: 250,
      selectedModules: ["module_advanced_finance"],
      billingCycle: "monthly",
      pilotCode: "KIDSSHINE",
    });
    assert.equal(pilot.isPilot, true);
    assert.equal(pilot.totalDueBdt, 0);
    assert.equal(pilot.monthlyNetBdt, 0);
  });

  it("removes prohibited marketing claims and legacy static pricing table from EducationOS homepage", () => {
    const homeSrc = fs.readFileSync(path.join(frontendRoot, "app/page.tsx"), "utf-8");
    assert.ok(!homeSrc.includes("PricingTable"), "Homepage must not mount legacy static PricingTable");
    assert.ok(!/guarantees zero/i.test(homeSrc), "Must not claim 'guarantees zero data leakage'");
    assert.ok(!/99\.9%/i.test(homeSrc), "Must not claim unverified 99.9% uptime");
    assert.ok(!/14-day free trial/i.test(homeSrc), "Must not claim unapproved 14-day free trial");
    assert.ok(!/30-day free trial/i.test(homeSrc), "Must not claim unapproved 30-day free trial");
    assert.ok(!/immutable audit/i.test(homeSrc), "Must not make unqualified immutable audit claim");
    assert.ok(homeSrc.includes("SchoolOS vs. AcademyOS"), "Must communicate workspace separation");
    assert.ok(homeSrc.includes("/pricing"), "Must link to pricing estimator");
    assert.ok(homeSrc.includes("/contact"), "Must link to quote/demo contact workflow");
  });

  it("enforces unified legal governance, noindex on unpublished drafts, and zero fabricated legal terms", () => {
    assert.equal(areAllLegalPoliciesPublished(), false);
    assert.equal(LEGAL_GOVERNANCE.officialWebsite, "https://educationosbd.com");

    const layoutSrc = fs.readFileSync(path.join(frontendRoot, "app/legal/layout.tsx"), "utf-8");
    assert.match(layoutSrc, /index:\s*false/);
    assert.match(layoutSrc, /follow:\s*false/);

    for (const policy of Object.values(LEGAL_POLICIES)) {
      assert.equal(policy.status, "PENDING_LEGAL_REVIEW");
      const filePath = path.join(frontendRoot, `app/legal/${policy.id}/page.tsx`);
      assert.ok(fs.existsSync(filePath), `Missing legal page: ${policy.path}`);
      const src = fs.readFileSync(filePath, "utf-8");
      assert.ok(!/@schoolos\.app/i.test(src), `${policy.path} must not contain placeholder @schoolos.app email`);
      assert.ok(!/EducationOS Technologies/i.test(src), `${policy.path} must not fabricate unverified legal entity name`);
      assert.ok(!/99\.9%/i.test(src), `${policy.path} must not promise unapproved 99.9% SLA`);
      assert.ok(!/14-Day Money-Back Guarantee/i.test(src), `${policy.path} must not promise unapproved money-back guarantee`);
      assert.ok(!/5–7 business days/i.test(src), `${policy.path} must not promise unapproved 5-7 business day refund SLA`);
      assert.ok(!/AES-256/i.test(src), `${policy.path} must not claim unverified encryption certification`);
      assert.ok(src.includes("LEGAL_POLICIES"), `${policy.path} must read metadata from LEGAL_POLICIES`);
    }

    const footerSrc = fs.readFileSync(path.join(frontendRoot, "components/public/PublicFooter.tsx"), "utf-8");
    assert.ok(footerSrc.includes("LEGAL_POLICIES"), "PublicFooter must derive legal links from LEGAL_POLICIES");
  });

  it("keeps unknown host 404 page dynamic and proxy cache headers tenant-isolated", () => {
    const notFoundSrc = fs.readFileSync(path.join(frontendRoot, "app/domain-not-found/page.tsx"), "utf-8");
    assert.match(notFoundSrc, /export const dynamic = "force-dynamic"/);

    const proxySrc = fs.readFileSync(path.join(frontendRoot, "proxy.ts"), "utf-8");
    assert.match(proxySrc, /private, no-store, max-age=0/);
    assert.match(proxySrc, /noindex, nofollow/);
  });
});
