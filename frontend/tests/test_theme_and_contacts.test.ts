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
});
