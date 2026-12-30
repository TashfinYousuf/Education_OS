import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // OMR scanner (camera) ar voice diary (microphone) product feature, tai nijer origin e chalu rakhlam
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=()" },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    return [
      { source: "/platform", destination: "/features", permanent: false },
      // These legacy aliases belong only to the EducationOS platform host.
      // Tenant custom domains own /privacy and /terms and must reach their
      // tenant-scoped pages through proxy.ts without being redirected here.
      {
        source: "/privacy",
        destination: "/legal/privacy",
        permanent: false,
        has: [{ type: "host", value: "^(?:www\\.)?educationosbd\\.com$" }],
      },
      {
        source: "/terms",
        destination: "/legal/terms",
        permanent: false,
        has: [{ type: "host", value: "^(?:www\\.)?educationosbd\\.com$" }],
      },
      { source: "/documentation", destination: "/docs", permanent: false },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/manifest.json",
        headers: [
          { key: "Content-Type", value: "application/manifest+json; charset=utf-8" },
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;