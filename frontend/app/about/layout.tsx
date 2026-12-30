import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About EducationOS — Institutional Software Built for Bangladesh",
  description:
    "Learn about EducationOS, our mission to modernize schools, colleges, and coaching academies across Bangladesh with reliable, bilingual institutional software.",
  alternates: { canonical: "https://educationosbd.com/about" },
  openGraph: {
    title: "About EducationOS — Modernizing Educational Institutions in Bangladesh",
    description:
      "Bilingual, multi-tenant institutional operating software built for Bangladeshi schools and academies.",
    url: "https://educationosbd.com/about",
  },
};

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
