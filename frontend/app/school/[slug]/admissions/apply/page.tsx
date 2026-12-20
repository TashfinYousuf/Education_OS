import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SchoolAdmissionsApplication from "@/components/school-site/SchoolAdmissionsApplication";
import { fetchPublicBootstrap } from "@/lib/website-api";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const site = await fetchPublicBootstrap(slug);
  if (!site) return { title: "Online Admission Application" };
  const name = site.brand_identity?.school_name || "School";
  return {
    title: `Online Admission Application | ${name}`,
    description: `Submit an online admission application to ${name}. Final admission follows school verification and approval.`,
    robots: { index: false, follow: true },
    openGraph: {
      title: `Online Admission Application | ${name}`,
      description: `Apply online to ${name}. The school will verify documents and fees before confirming admission.`,
      type: "website",
      siteName: name,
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
