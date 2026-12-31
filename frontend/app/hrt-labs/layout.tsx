import type { Metadata } from "next";

const siteUrl = "https://hrtlabs.educationosbd.com";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "HRT Labs — Engineering Intelligence. Empowering Humanity.",
    template: "%s | HRT Labs",
  },
  description:
    "Humane Revolution Technologies is an independent research and technology initiative building intelligent systems, secure digital infrastructure and human-centered products.",
  alternates: { canonical: siteUrl },
  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: "HRT Labs",
    title: "HRT Labs — Engineering Intelligence. Empowering Humanity.",
    description:
      "Research-led technology across artificial intelligence, cybersecurity, intelligent systems and human-centered innovation.",
  },
  twitter: {
    card: "summary_large_image",
    title: "HRT Labs — Engineering Intelligence. Empowering Humanity.",
    description:
      "Research-led technology for a more capable, secure and humane future.",
  },
  robots: { index: true, follow: true },
};

export default function HrtLabsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
