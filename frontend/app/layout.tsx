import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";
import PWAInstallPrompt from "@/components/PWAInstallPrompt";

// System font variables for offline build resilience
const geistSans = { variable: "--font-geist-sans" };
const geistMono = { variable: "--font-geist-mono" };

export const metadata: Metadata = {
  metadataBase: new URL("https://educationosbd.com"),
  title: {
    default: "EducationOS — #1 School, College & Coaching Management Platform in Bangladesh",
    template: "%s | EducationOS",
  },
  description:
    "Stop losing hours to paper registers and fee disputes. EducationOS unites admissions, attendance, NCTB exams, fee collection, guardian portals & AI learning in one secure platform — launch your school online in minutes.",
  keywords: [
    "EducationOS",
    "Education OS Bangladesh",
    "school management software Bangladesh",
    "college management system BD",
    "coaching center management software",
    "student fee management Bangladesh",
    "online admission system Bangladesh",
    "SchoolOS",
    "AcademyOS",
  ],
  manifest: "/manifest.json",
  alternates: {
    canonical: "https://educationosbd.com",
  },
  openGraph: {
    type: "website",
    url: "https://educationosbd.com",
    siteName: "EducationOS",
    locale: "en_US",
    alternateLocale: ["bn_BD"],
    title: "EducationOS — Run Your Entire School, College or Academy on Autopilot",
    description:
      "Replace scattered registers, manual fee sheets, and disconnected apps with one secure operating system built for Bangladesh. Admissions, attendance, exams, receipts & branded school website included.",
    images: [{ url: "/icons/educationos-logo.png", width: 512, height: 512, alt: "EducationOS Official Logo" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "EducationOS — Run Your Entire School, College or Academy on Autopilot",
    description:
      "Admissions, attendance, NCTB exams, fee collection, guardian portals & AI learning in one secure platform built for Bangladesh.",
    images: ["/icons/educationos-logo.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: [{ url: "/icons/favicon-32x32.png", type: "image/png" }],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "EducationOS"
  }
};

export const viewport: Viewport = {
  themeColor: "#2563eb",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en" suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><Providers>{children}</Providers>
        <PWAInstallPrompt />
      </body>
    </html>
  );
}
