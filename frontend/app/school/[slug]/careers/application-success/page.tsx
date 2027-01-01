import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { SchoolCareerSuccessView } from "@/components/school-site/SchoolCareersViews";
import { generateSchoolSubpageMetadata } from "@/lib/school-metadata";
import { fetchPublicBootstrap } from "@/lib/website-api";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const meta = await generateSchoolSubpageMetadata(slug, "Application Received");
  return { ...meta, robots: { index: false, follow: false } };
}

export default async function SchoolCareerSuccessPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview_token?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const site = await fetchPublicBootstrap(slug, sp?.preview_token);
  if (!site) notFound();
  return (
    <Suspense fallback={null}>
      <SchoolCareerSuccessView site={site} />
    </Suspense>
  );
}
