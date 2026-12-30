import React from "react";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Script from "next/script";
import SchoolSiteShell from "@/components/school-site/SchoolSiteShell";
import { SCHOOL_SUBPAGE_SEO, normalizeSchoolSubpath } from "@/lib/school-metadata";
import {
  fetchPublicBootstrap,
  fetchPublicBootstrapForMetadata,
  resolvePublicMediaUrl,
} from "@/lib/website-api";

export const dynamic = "force-dynamic";

export async function generateViewport({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Viewport> {
  const { slug } = await params;
  const site = await fetchPublicBootstrapForMetadata(slug);
  const theme = site?.theme_config || {};
  return {
    width: "device-width",
    initialScale: 1,
    themeColor: typeof theme.primary_navy === "string" ? theme.primary_navy : "#173B67",
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const hdrs = await headers();
  const previewToken = hdrs.get("x-educationos-preview-token");
  const canonicalHostHdr = hdrs.get("x-educationos-canonical-host");
  const pathnameHdr = hdrs.get("x-educationos-pathname");
  const preventIndexing = hdrs.get("x-educationos-prevent-indexing") === "1";

  const site = await fetchPublicBootstrapForMetadata(slug, previewToken);
  if (!site) {
    return {
      title: "School Website",
      icons: {
        icon: [{ url: "/favicon.ico" }],
        shortcut: [{ url: "/favicon.ico" }],
        apple: [{ url: "/favicon.ico" }],
      },
      appleWebApp: { capable: true, title: "School Website" },
    };
  }
  const seo = site.seo_settings || {};
  const brand = site.brand_identity || {};
  const title = seo.site_title_en || brand.school_name || "Institutional Website";
  const description =
    seo.meta_description_en || `Official website of ${brand.school_name || "Institution"}.`;
  const canonicalDomain =
    canonicalHostHdr || seo.canonical_domain || site.domain?.canonical_hostname;
  const subpath = normalizeSchoolSubpath(pathnameHdr);
  const canonicalUrl = canonicalDomain
    ? `https://${canonicalDomain}${subpath === "/" ? "" : subpath}`
    : undefined;
  // Always emit the deterministic 1200x630 PNG social card on the school's own host
  // so Facebook, WhatsApp, and Messenger crawlers receive a reliable tenant-branded preview.
  const ogImg = canonicalDomain
    ? new URL("/opengraph-image", `https://${canonicalDomain}`).toString()
    : resolvePublicMediaUrl(
        seo.og_image_url || brand.hero_image_url || brand.logo_url,
        site.slug,
        previewToken
      );
  const logoSrc = resolvePublicMediaUrl(brand.logo_url, site.slug, previewToken);
  const faviconSrc = resolvePublicMediaUrl(
    (brand as Record<string, string | undefined>).favicon_url || brand.logo_url,
    site.slug,
    previewToken
  );
  const appleIconSrc = resolvePublicMediaUrl(
    (brand as Record<string, string | undefined>).apple_touch_icon_url || brand.logo_url,
    site.slug,
    previewToken
  );

  return {
    title,
    description,
    metadataBase: canonicalUrl ? new URL(canonicalUrl) : undefined,
    manifest: "/manifest.json",
    // Never inherit EducationOS icons on a tenant site; /favicon.ico resolves from this host.
    icons: {
      icon: [
        { url: faviconSrc || "/favicon.ico", sizes: "32x32", type: "image/png" },
        ...(logoSrc && logoSrc !== faviconSrc ? [{ url: logoSrc, sizes: "512x512", type: "image/png" }] : []),
      ],
      shortcut: [{ url: faviconSrc || "/favicon.ico", type: "image/png" }],
      apple: [{ url: appleIconSrc || logoSrc || "/favicon.ico", sizes: "180x180", type: "image/png" }],
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: brand.school_name || title,
    },
    keywords: Array.isArray(seo.keywords) ? seo.keywords : undefined,
    alternates: canonicalUrl ? { canonical: canonicalUrl } : undefined,
    robots: site.is_preview
      ? { index: false, follow: false }
      : preventIndexing
      ? { index: false, follow: true }
      : { index: true, follow: true },
    openGraph: {
      title,
      description,
      type: "website",
      url: canonicalUrl,
      siteName: brand.school_name || title,
      locale: "en_US",
      alternateLocale: ["bn_BD"],
      images: ogImg
        ? [{ url: ogImg, width: 1200, height: 630, type: "image/png", alt: brand.school_name || title }]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImg ? [ogImg] : undefined,
    },
  };
}

export default async function SchoolSiteLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const hdrs = await headers();
  const previewToken = hdrs.get("x-educationos-preview-token");
  const basePathHdr = hdrs.get("x-educationos-base-path");
  const pathnameHdr = hdrs.get("x-educationos-pathname");
  const effectiveBasePath = basePathHdr !== null ? basePathHdr : `/school/${slug}`;

  const site = await fetchPublicBootstrap(slug, previewToken);
  if (!site) {
    notFound();
  }

  const brand = site.brand_identity || {};
  const seo = site.seo_settings || {};
  const canonicalHostHdr = hdrs.get("x-educationos-canonical-host");
  const effectiveCanonicalDomain =
    canonicalHostHdr || seo.canonical_domain || site.domain?.canonical_hostname;
  const canonicalUrl = effectiveCanonicalDomain ? `https://${effectiveCanonicalDomain}` : undefined;
  const subpath = normalizeSchoolSubpath(pathnameHdr);
  const logoSrc = resolvePublicMediaUrl(brand.logo_url, site.slug, previewToken);
  const schoolMapUrl =
    site.slug === "kidsshine"
      ? "https://maps.app.goo.gl/LvHxvrfjTSVLFvzd7?g_st=ac"
      : resolveSafeHttpUrl(brand.map_link);

  // Verified-facts-only School + EducationalOrganization JSON-LD (zero unverified EIIN/founding year/rankings)
  const orgNode: Record<string, unknown> = {
    "@type": ["School", "EducationalOrganization"],
    name: brand.school_name,
    ...(brand.school_name_bn ? { alternateName: brand.school_name_bn } : {}),
    ...(canonicalUrl ? { url: canonicalUrl } : {}),
    ...(logoSrc ? { logo: logoSrc } : {}),
    ...(schoolMapUrl ? { hasMap: schoolMapUrl } : {}),
    ...(brand.primary_phone ? { telephone: brand.primary_phone } : {}),
    ...(brand.email ? { email: brand.email } : {}),
    ...(brand.address
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: brand.address,
            ...(seo.local_seo_city ? { addressLocality: seo.local_seo_city } : {}),
            addressCountry: "BD",
          },
        }
      : {}),
    ...(brand.facebook_url ? { sameAs: [brand.facebook_url] } : {}),
  };

  const graphNodes: Record<string, unknown>[] = [orgNode];
  const subpageMeta = subpath !== "/" ? SCHOOL_SUBPAGE_SEO[subpath] : undefined;
  if (canonicalUrl && subpageMeta) {
    graphNodes.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: brand.school_name || "Home",
          item: canonicalUrl,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: subpageMeta.labelEn,
          item: `${canonicalUrl}${subpath}`,
        },
      ],
    });
  }

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@graph": graphNodes,
  };

  return (
    <>
      <Script
        id={`school-jsonld-${site.slug}`}
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SchoolSiteShell
        site={site}
        basePath={effectiveBasePath}
        previewToken={previewToken}
      >
        {children}
      </SchoolSiteShell>
    </>
  );
}
