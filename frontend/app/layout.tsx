import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";
import PWAInstallPrompt from "@/components/PWAInstallPrompt";

// System font variables for offline build resilience
const geistSans = { variable: "--font-geist-sans" };
const geistMono = { variable: "--font-geist-mono" };

export const metadata: Metadata = {
  metadataBase: new URL("https://educationosbd.com"),
  title: "EducationOS - Institutional OS",
  description: "Unified AI-Integrated Institutional Management for Schools and Coaching Centers.",
  manifest: "/manifest.json",
  openGraph: {
    type: "website",
    url: "https://educationosbd.com",
    siteName: "EducationOS",
    title: "EducationOS - Institutional Operating Platform",
    description: "Unified multi-tenant platform for schools, colleges, and coaching academies in Bangladesh.",
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "EducationOS" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "EducationOS - Institutional Operating Platform",
    description: "Unified multi-tenant platform for schools, colleges, and coaching academies in Bangladesh.",
    images: ["/icons/icon-512.png"],
  },
  icons: {
    icon: [
      { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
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
