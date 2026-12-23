// frontend/lib/legal-policies.ts
// Single authoritative governance & metadata registry for EducationOS legal policies.
// Do NOT invent legal entity names, registration numbers, office addresses, or unverified email addresses.

export type LegalPolicyStatus =
  | "DRAFT"
  | "PENDING_LEGAL_REVIEW"
  | "OWNER_APPROVED"
  | "PUBLISHED";

export interface LegalPolicyRecord {
  id: "privacy" | "terms" | "refund" | "cancellation" | "payment";
  path: string;
  title: string;
  shortLabel: string;
  version: string;
  status: LegalPolicyStatus;
  effectiveDateLabel: string;
  lastUpdated: string;
}

export const LEGAL_GOVERNANCE = {
  platformName: "EducationOS",
  officialWebsite: "https://educationosbd.com",
  contactPath: "/contact",
  defaultStatus: "PENDING_LEGAL_REVIEW" as LegalPolicyStatus,
  reviewBannerText:
    "PENDING LEGAL REVIEW & OWNER SIGN-OFF — This document is a working operational draft aligned to verified platform behavior and is not yet a legally finalized policy.",
} as const;

export const LEGAL_POLICIES: Record<LegalPolicyRecord["id"], LegalPolicyRecord> = {
  privacy: {
    id: "privacy",
    path: "/legal/privacy",
    title: "Privacy Policy",
    shortLabel: "Privacy Policy",
    version: "2.0-draft",
    status: "PENDING_LEGAL_REVIEW",
    effectiveDateLabel: "Pending Legal Review & Owner Sign-Off",
    lastUpdated: "December 2026",
  },
  terms: {
    id: "terms",
    path: "/legal/terms",
    title: "Terms of Service",
    shortLabel: "Terms of Service",
    version: "2.0-draft",
    status: "PENDING_LEGAL_REVIEW",
    effectiveDateLabel: "Pending Legal Review & Owner Sign-Off",
    lastUpdated: "December 2026",
  },
  refund: {
    id: "refund",
    path: "/legal/refund",
    title: "Refund Policy",
    shortLabel: "Refund Policy",
    version: "2.0-draft",
    status: "PENDING_LEGAL_REVIEW",
    effectiveDateLabel: "Pending Legal Review & Owner Sign-Off",
    lastUpdated: "December 2026",
  },
  cancellation: {
    id: "cancellation",
    path: "/legal/cancellation",
    title: "Cancellation Policy",
    shortLabel: "Cancellation Policy",
    version: "2.0-draft",
    status: "PENDING_LEGAL_REVIEW",
    effectiveDateLabel: "Pending Legal Review & Owner Sign-Off",
    lastUpdated: "December 2026",
  },
  payment: {
    id: "payment",
    path: "/legal/payment",
    title: "Payment Policy",
    shortLabel: "Payment Policy",
    version: "1.0-draft",
    status: "PENDING_LEGAL_REVIEW",
    effectiveDateLabel: "Pending Legal Review & Owner Sign-Off",
    lastUpdated: "December 2026",
  },
};

export function isPolicyPublished(id: LegalPolicyRecord["id"]): boolean {
  return LEGAL_POLICIES[id].status === "PUBLISHED";
}

export function areAllLegalPoliciesPublished(): boolean {
  return Object.values(LEGAL_POLICIES).every((p) => p.status === "PUBLISHED");
}
