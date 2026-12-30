import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Security & Multi-Tenant Isolation — PostgreSQL RLS & Audit Logs",
  description:
    "Learn how EducationOS protects student and financial records with PostgreSQL Row-Level Security, RBAC, MFA, encrypted storage, and strict tenant isolation.",
  alternates: { canonical: "https://educationosbd.com/security" },
  openGraph: {
    title: "EducationOS Security — Enterprise Multi-Tenant Data Protection",
    description:
      "PostgreSQL RLS, role-based access control, MFA, and auditable tenant isolation built for educational institutions.",
    url: "https://educationosbd.com/security",
  },
};

export default function SecurityLayout({ children }: { children: React.ReactNode }) {
  return children;
}
