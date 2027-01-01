import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SchoolCareerApplyView } from "@/components/school-site/SchoolCareersViews";
import { generateSchoolSubpageMetadata } from "@/lib/school-metadata";
import { fetchPublicVacancyDetail } from "@/lib/recruitment-api";
import { fetchPublicBootstrap } from "@/lib/website-api";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; jobSlug: string }>;
}): Promise<Metadata> {
  const { slug, jobSlug } = await params;
  const vacancy = await fetchPublicVacancyDetail(slug, jobSlug);
  const meta = await generateSchoolSubpageMetadata(slug, `Apply — ${vacancy?.title || "Career"}`);
  return { ...meta, robots: { index: false, follow: false } };
}

export default async function SchoolVacancyApplyPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; jobSlug: string }>;
  searchParams: Promise<{ preview_token?: string }>;
}) {
  const [{ slug, jobSlug }, sp] = await Promise.all([params, searchParams]);
  const [site, vacancy] = await Promise.all([
    fetchPublicBootstrap(slug, sp?.preview_token),
    fetchPublicVacancyDetail(slug, jobSlug, sp?.preview_token),
  ]);
  if (!site || !vacancy) notFound();
  return <SchoolCareerApplyView site={site} vacancy={vacancy} />;
}
