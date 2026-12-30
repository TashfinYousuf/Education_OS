import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Features — Admissions, Attendance, Exams, Fees & AI Learning",
  description:
    "Discover every EducationOS module: online admissions, daily attendance, NCTB exam grading, fee ledgers, guardian portals, smart library, and school websites.",
  alternates: { canonical: "https://educationosbd.com/features" },
  openGraph: {
    title: "EducationOS Features — Complete Institutional Operating System",
    description:
      "Admissions, attendance, NCTB exams, fee receipts, guardian portals, and institutional websites in one unified platform.",
    url: "https://educationosbd.com/features",
  },
};

export default function FeaturesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
