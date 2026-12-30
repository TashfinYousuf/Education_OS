import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Support & Help Desk — Institutional Onboarding & Technical Assistance",
  description:
    "Get direct onboarding assistance, technical support, and institutional training for EducationOS across Bangladesh.",
  alternates: { canonical: "https://educationosbd.com/support" },
  openGraph: {
    title: "EducationOS Support — Onboarding & Institutional Help Desk",
    description:
      "Direct support channels for school administrators, teachers, students, and guardians on EducationOS.",
    url: "https://educationosbd.com/support",
  },
};

export default function SupportLayout({ children }: { children: React.ReactNode }) {
  return children;
}
