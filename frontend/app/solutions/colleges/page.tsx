import type { Metadata } from "next";
import CollegesSolutionPage from "@/components/public/solutions/CollegesSolutionPage";

const canonicalUrl = "https://educationosbd.com/solutions/colleges";

export const metadata: Metadata = {
  title: "College Management System for Bangladesh | EducationOS",
  description: "Manage higher secondary and college operations with academic streams, multi-shift scheduling, HSC assessments, and fee reconciliation on EducationOS.",
  alternates: { canonical: canonicalUrl },
  openGraph: {
    type: "website",
    title: "College Management System for Bangladesh | EducationOS",
    description: "Manage higher secondary and college operations with academic streams, multi-shift scheduling, HSC assessments, and fee reconciliation on EducationOS.",
    url: canonicalUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "College Management System for Bangladesh | EducationOS",
    description: "Manage higher secondary and college operations with academic streams, multi-shift scheduling, HSC assessments, and fee reconciliation on EducationOS.",
  },
};

export default function CollegesSolutionPageRoute() {
  return <CollegesSolutionPage />;
}
