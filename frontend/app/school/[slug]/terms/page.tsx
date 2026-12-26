import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchPublicBootstrap } from "@/lib/website-api";
import { generateSchoolSubpageMetadata } from "@/lib/school-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return generateSchoolSubpageMetadata(slug, (_site, name) => ({
    title: `Terms & Conditions | ${name}`,
    description: `Official institutional terms and conditions for ${name}.`,
  }));
}

export default async function SchoolTermsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview_token?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const site = await fetchPublicBootstrap(slug, sp?.preview_token);
  if (!site) notFound();

  const brand = site.brand_identity || {};
  const schoolName = brand.school_name || "Institution";
  const phone = brand.primary_phone || "";
  const email = brand.email || "";

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#D9A441]">Institutional Policy</p>
        <h1 className="text-3xl font-extrabold text-[#173B67] dark:text-white">
          {schoolName} — Terms &amp; Conditions
        </h1>
        <p className="text-xs text-slate-500">
          Governs use of the official website, online admissions, and parent/student portal of {schoolName}.
        </p>
      </div>

      <section className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <h2 className="text-lg font-bold text-[#173B67] dark:text-white">1. Online Admissions &amp; Provisional Receipts</h2>
        <p>
          Submitting an online admission application generates a unique provisional receipt and application reference.
          Final enrollment is confirmed only after {schoolName} verifies required documents, applicable fees/discounts,
          and payment confirmation.
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <h2 className="text-lg font-bold text-[#173B67] dark:text-white">2. Portal Access &amp; Conduct</h2>
        <p>
          Student and guardian portal credentials are strictly personal. Users must not share credentials or attempt to
          access records belonging to other students.
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <h2 className="text-lg font-bold text-[#173B67] dark:text-white">3. Office Contact</h2>
        <p>
          For questions regarding admissions, fees, or institutional terms, contact {schoolName}
          {phone ? ` at ${phone}` : ""}
          {email ? ` or ${email}` : ""}.
        </p>
      </section>
    </div>
  );
}
