import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pricing — Capacity-Based School & Coaching Plans",
  description:
    "Explore transparent BDT pricing and interactive ROI calculators for schools, colleges, and coaching academies in Bangladesh on EducationOS.",
  alternates: { canonical: "https://educationosbd.com/pricing" },
  openGraph: {
    title: "EducationOS Pricing — Plans for Schools, Colleges & Academies",
    description:
      "Calculate your institutional plan by active student volume and modules on EducationOS.",
    url: "https://educationosbd.com/pricing",
  },
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
