import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SchoolCareersListView } from "@/components/school-site/SchoolCareersViews";
import { generateSchoolSubpageMetadata } from "@/lib/school-metadata";
import { fetchPublicVacancies } from "@/lib/recruitment-api";
import { fetchPublicBootstrap } from "@/lib/website-api";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return generateSchoolSubpageMetadata(slug, "Careers");
}

export default async function SchoolCareersPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview_token?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const [site, vacancies] = await Promise.all([
    fetchPublicBootstrap(slug, sp?.preview_token),
    fetchPublicVacancies(slug, sp?.preview_token),
  ]);
  if (!site) notFound();
  return <SchoolCareersListView site={site} vacancies={vacancies} />;
}
