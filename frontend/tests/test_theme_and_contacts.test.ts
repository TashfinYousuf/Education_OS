import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, "..");

function readRel(relPath: string): string {
  return fs.readFileSync(path.join(frontendRoot, relPath), "utf-8");
}

describe("Public Theme Toggle & Contact Configuration Hygiene", () => {
  it("uses the verified Kids Shine Google Maps place link across tenant navigation, contact, and structured data", () => {
    const mapUrl = "https://maps.app.goo.gl/LvHxvrfjTSVLFvzd7?g_st=ac";
    const shellSrc = readRel("components/school-site/SchoolSiteShell.tsx");
    const contactSrc = readRel("components/school-site/SchoolSubpages.tsx");
    const layoutSrc = readRel("app/school/[slug]/layout.tsx");

    assert.ok(shellSrc.includes(mapUrl), "header/footer directions must use the verified school listing");
    assert.ok(contactSrc.includes(mapUrl), "contact-page directions must use the verified school listing");
    assert.ok(layoutSrc.includes(mapUrl), "School JSON-LD must publish the verified hasMap destination");
    assert.ok(layoutSrc.includes("hasMap"));
  });
  it("sets distinct self-canonical metadata for each EducationOS solution landing page", () => {
    const cases = [
      ["schools", "https://educationosbd.com/solutions/schools"],
      ["colleges", "https://educationosbd.com/solutions/colleges"],
      ["academies", "https://educationosbd.com/solutions/academies"],
    ] as const;
    const parentLayout = readRel("app/solutions/layout.tsx");
    assert.ok(!parentLayout.includes("alternates: { canonical:"), "parent layout must not force one canonical onto child routes");
    for (const [route, canonical] of cases) {
      const page = readRel(`app/solutions/${route}/page.tsx`);
      assert.ok(page.includes(canonical), `/${route} must declare its own canonical URL`);
      assert.ok(page.includes("alternates: { canonical: canonicalUrl }"));
    }
  });

  it("removes fake schoolos.app emails and placeholder phone numbers from public pages", () => {
    const pages = [
      "app/contact/page.tsx",
      "app/support/page.tsx",
      "app/security/page.tsx",
    ];

    for (const rel of pages) {
      const src = readRel(rel);
      assert.ok(!src.includes("schoolos.app"), `${rel} must not contain fake schoolos.app addresses`);
      assert.ok(!src.includes("1700-000000"), `${rel} must not contain placeholder phone numbers`);
      assert.ok(!src.includes("01700000000"), `${rel} must not contain placeholder phone numbers`);
      assert.ok(src.includes("admin@educationosbd.com"), `${rel} must use verified platform contact email`);
    }
  });

  it("wires /contact and /support to the live public support-profile endpoint and feedback intake", () => {
    const contactSrc = readRel("app/contact/page.tsx");
    const supportSrc = readRel("app/support/page.tsx");

    assert.ok(contactSrc.includes("/api/v1/platform/public/support-profile"));
    assert.ok(contactSrc.includes("/api/v1/platform/public/feedback"));
    assert.ok(!contactSrc.includes("Dhaka & Cumilla, Bangladesh"));
    assert.ok(supportSrc.includes("/api/v1/platform/public/support-profile"));
    assert.ok(!supportSrc.includes("Stage 12.8"));
  });

  it("mounts ThemeToggle in SchoolSiteShell and PublicNavbar for both tenant and platform sites", () => {
    const shellSrc = readRel("components/school-site/SchoolSiteShell.tsx");
    assert.ok(shellSrc.includes('import ThemeToggle from "@/components/ThemeToggle"'));
    assert.ok(shellSrc.includes("<ThemeToggle />"));

    const navSrc = readRel("components/public/PublicNavbar.tsx");
    assert.ok(navSrc.includes('import ThemeToggle from "@/components/ThemeToggle"'));
    assert.ok(navSrc.includes("<ThemeToggle />"));
  });

  it("implements Light/Dark/System cycling with mount guard and accessible aria-label in ThemeToggle", () => {
    const toggleSrc = readRel("components/ThemeToggle.tsx");
    assert.ok(toggleSrc.includes("useTheme"));
    assert.ok(toggleSrc.includes('setTheme("dark")'));
    assert.ok(toggleSrc.includes('setTheme("system")'));
    assert.ok(toggleSrc.includes('setTheme("light")'));
    assert.ok(toggleSrc.includes("if (!mounted)"));
    assert.ok(toggleSrc.includes("aria-label="));
    assert.ok(toggleSrc.includes('type="button"'));
  });

  it("persists PWAInstallPrompt dismissal per browser session and fixes mobile dashboard header", () => {
    const pwaSrc = readRel("components/PWAInstallPrompt.tsx");
    assert.ok(pwaSrc.includes("PWA_PROMPT_SESSION_KEY"));
    assert.ok(pwaSrc.includes("window.sessionStorage.setItem"));
    assert.ok(pwaSrc.includes("!dismissedForSession"));

    const layoutSrc = readRel("app/dashboard/layout.tsx");
    assert.ok(layoutSrc.includes("min-w-0 flex-1 overflow-hidden"));
    assert.ok(layoutSrc.includes("DashboardAIAssistant"));
    assert.ok(!layoutSrc.includes('className="hidden md:flex items-center gap-2 pl-2 border-l'));

    const aiSrc = readRel("components/DashboardAIAssistant.tsx");
    assert.ok(aiSrc.includes("/api/v1/ai/assistant/chat"));
    assert.ok(aiSrc.includes("/api/v1/ai/assistant/upload"));
    assert.ok(aiSrc.includes("/api/v1/ai/assistant/escalate"));
    assert.ok(aiSrc.includes("5 * 1024 * 1024"));

    const supportSrc = readRel("app/support/page.tsx");
    assert.ok(supportSrc.includes("/api/v1/platform/public/feedback"));
    assert.ok(supportSrc.includes("HELP_GUIDES"));
  });

  it("installs official EducationOS & school assets, removes Review Draft, and mounts poster/tour/library/ID card", () => {
    assert.ok(fs.existsSync(path.join(frontendRoot, "public/icons/educationos-logo.png")));
    assert.ok(fs.existsSync(path.join(frontendRoot, "public/favicon.ico")));
    assert.ok(fs.existsSync(path.join(frontendRoot, "public/images/kidsshine/logo.png")));
    assert.ok(fs.existsSync(path.join(frontendRoot, "public/images/kidsshine/campus-building.jpg")));
    assert.ok(fs.existsSync(path.join(frontendRoot, "public/images/kidsshine/admission-poster-2026-27.jpg")));

    const footerSrc = readRel("components/public/PublicFooter.tsx");
    assert.ok(!footerSrc.includes("(Review Draft)"), "PublicFooter must not display (Review Draft) badges");
    assert.ok(footerSrc.includes("/icons/educationos-logo.png"));

    const posterSrc = readRel("components/school-site/AdmissionPosterModal.tsx");
    assert.ok(posterSrc.includes("2027-03-31"));
    assert.ok(posterSrc.includes("ADMISSION_POSTER_SESSION_KEY"));

    const cssSrc = readRel("app/globals.css");
    assert.ok(cssSrc.includes(".eos-public-surface"));
    assert.ok(cssSrc.includes(".school-site-surface"));

    assert.ok(fs.existsSync(path.join(frontendRoot, "components/StudentIdCard.tsx")));
    assert.ok(fs.existsSync(path.join(frontendRoot, "components/DashboardTourGuide.tsx")));
    assert.ok(fs.existsSync(path.join(frontendRoot, "components/ui/ActionSuccessModal.tsx")));
    assert.ok(fs.existsSync(path.join(frontendRoot, "app/dashboard/library/page.tsx")));
  });
});
