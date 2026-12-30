import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Solutions — K-12 Schools, Colleges & Coaching Academies",
  description:
    "Purpose-built institutional workflows for K-12 formal schools (SchoolOS), higher secondary colleges, and coaching or model test academies (AcademyOS) in Bangladesh.",
  alternates: { canonical: "https://educationosbd.com/solutions" },
  openGraph: {
    title: "EducationOS Solutions — SchoolOS, Colleges & AcademyOS",
    description:
      "Separate or unified digital operations for formal K-12 schools, colleges, and coaching centers in Bangladesh.",
    url: "https://educationosbd.com/solutions",
  },
};

export default function SolutionsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
