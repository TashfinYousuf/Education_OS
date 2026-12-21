import React from "react";
import type { Metadata } from "next";
import { areAllLegalPoliciesPublished, LEGAL_GOVERNANCE } from "@/lib/legal-policies";

export function generateMetadata(): Metadata {
  const published = areAllLegalPoliciesPublished();
  return {
    title: {
      template: `%s | ${LEGAL_GOVERNANCE.platformName}`,
      default: `Legal Policies | ${LEGAL_GOVERNANCE.platformName}`,
    },
    robots: published
      ? { index: true, follow: true }
      : { index: false, follow: false },
  };
}

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
