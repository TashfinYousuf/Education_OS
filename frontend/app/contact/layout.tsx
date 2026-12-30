import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact & Campus Demo — EducationOS Bangladesh",
  description:
    "Request a live campus demo, institutional pricing proposal, or onboarding consultation with the EducationOS team in Bangladesh.",
  alternates: { canonical: "https://educationosbd.com/contact" },
  openGraph: {
    title: "Contact EducationOS — Book a Campus Demo",
    description:
      "Connect with EducationOS for school onboarding, custom domain setup, and institutional demos.",
    url: "https://educationosbd.com/contact",
  },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
