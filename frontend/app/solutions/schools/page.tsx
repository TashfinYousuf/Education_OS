import type { Metadata } from "next";
import SchoolsSolutionPage from "@/components/public/solutions/SchoolsSolutionPage";

const canonicalUrl = "https://educationosbd.com/solutions/schools";

export const metadata: Metadata = {
  title: "School Management Software for Bangladesh | EducationOS",
  description: "Explore SchoolOS for Bangladeshi primary and secondary schools: NCTB grading, attendance, fee ledgers, guardian alerts, and institutional workflows.",
  alternates: { canonical: canonicalUrl },
  openGraph: {
    type: "website",
    title: "School Management Software for Bangladesh | EducationOS",
    description: "Explore SchoolOS for Bangladeshi primary and secondary schools: NCTB grading, attendance, fee ledgers, guardian alerts, and institutional workflows.",
    url: canonicalUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "School Management Software for Bangladesh | EducationOS",
    description: "Explore SchoolOS for Bangladeshi primary and secondary schools: NCTB grading, attendance, fee ledgers, guardian alerts, and institutional workflows.",
  },
};

export default function SchoolsSolutionPageRoute() {
  return <SchoolsSolutionPage />;
}
