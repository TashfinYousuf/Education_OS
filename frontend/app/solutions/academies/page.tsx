import type { Metadata } from "next";
import AcademiesSolutionPage from "@/components/public/solutions/AcademiesSolutionPage";

const canonicalUrl = "https://educationosbd.com/solutions/academies";

export const metadata: Metadata = {
  title: "Coaching & Academy Management Software | EducationOS",
  description: "Run coaching batches, live MCQ exams, negative marking, merit rankings, and AI-assisted learning workflows with AcademyOS.",
  alternates: { canonical: canonicalUrl },
  openGraph: {
    type: "website",
    title: "Coaching & Academy Management Software | EducationOS",
    description: "Run coaching batches, live MCQ exams, negative marking, merit rankings, and AI-assisted learning workflows with AcademyOS.",
    url: canonicalUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "Coaching & Academy Management Software | EducationOS",
    description: "Run coaching batches, live MCQ exams, negative marking, merit rankings, and AI-assisted learning workflows with AcademyOS.",
  },
};

export default function AcademiesSolutionPageRoute() {
  return <AcademiesSolutionPage />;
}
