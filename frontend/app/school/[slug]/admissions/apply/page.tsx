import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import SchoolAdmissionsApplication from "@/components/school-site/SchoolAdmissionsApplication";
import { fetchPublicBootstrap, resolvePublicMediaUrl } from "@/lib/website-api";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const hdrs = await headers();
  const site = await fetchPublicBootstrap(slug, hdrs.get("x-educationos-preview-token"));
  if (!site) return { title: "Online Admission Application", robots: { index: false, follow: false } };
  const name = site.brand_identity?.school_name || "School";
  const title = `Online Admission Application | ${name}`;
  const description = `Apply online to ${name}. The school will verify documents and fees before confirming admission.`;
  const canonicalHost =
    hdrs.get("x-educationos-canonical-host") ||
    site.seo_settings?.canonical_domain ||
    site.domain?.canonical_hostname;
  const canonical = canonicalHost ? `https://${canonicalHost}/admissions/apply` : undefined;
  const image = resolvePublicMediaUrl(
    site.seo_settings?.og_image_url || site.brand_identity?.hero_image_url || site.brand_identity?.logo_url,
    site.slug
  );
  return {
    title,
    description,
    alternates: canonical ? { canonical } : undefined,
    robots: { index: false, follow: true },
    openGraph: {
      title,
      description,
      type: "website",
      url: canonical,
      siteName: name,
      images: image ? [{ url: image, alt: name }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}

export default async function SchoolAdmissionsApplyPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview_token?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const site = await fetchPublicBootstrap(slug, query?.preview_token);
  if (!site) notFound();
  return <SchoolAdmissionsApplication site={site} />;
}
