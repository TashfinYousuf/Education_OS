import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SchoolClassRoutineView } from "@/components/school-site/SchoolExtraPages";
import { generateSchoolSubpageMetadata } from "@/lib/school-metadata";
import {
  fetchOptionalPublicSection,
  fetchPublicAcademics,
  fetchPublicBootstrap,
} from "@/lib/website-api";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return generateSchoolSubpageMetadata(slug, "Class Routine", "/class-routine");
}

export default async function SchoolClassRoutinePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview_token?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const pt = sp?.preview_token;
  const [site, academicsRes] = await Promise.all([
    fetchPublicBootstrap(slug, pt),
    fetchOptionalPublicSection(() => fetchPublicAcademics(slug, pt), "class-routine.academics"),
  ]);
  if (!site) notFound();
  return <SchoolClassRoutineView site={site} academicsData={academicsRes.data} />;
}
