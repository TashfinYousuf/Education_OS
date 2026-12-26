import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchPublicBootstrap } from "@/lib/website-api";
import { generateSchoolSubpageMetadata } from "@/lib/school-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return generateSchoolSubpageMetadata(slug, (_site, name) => ({
    title: `Privacy Policy | ${name}`,
    description: `Official institutional privacy policy for ${name}.`,
  }));
}

export default async function SchoolPrivacyPage({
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
  const address = brand.address || "";
  const phone = brand.primary_phone || "";
  const email = brand.email || "";

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#D9A441]">Institutional Policy</p>
        <h1 className="text-3xl font-extrabold text-[#173B67] dark:text-white">
          {schoolName} — Privacy Policy
        </h1>
        <p className="text-xs text-slate-500">
          Applies exclusively to the official institutional website and admission portal of {schoolName}.
        </p>
      </div>

      <section className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <h2 className="text-lg font-bold text-[#173B67] dark:text-white">1. Information We Collect</h2>
        <p>
          When guardians or visitors submit an admission inquiry, online admission application, or contact request to{" "}
          <strong>{schoolName}</strong>, we collect only the details necessary for academic administration and
          guardian communication (such as student name, date of birth, class/medium selection, guardian contact number,
          and submitted admission documents).
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <h2 className="text-lg font-bold text-[#173B67] dark:text-white">2. How Student &amp; Guardian Data Is Protected</h2>
        <p>
          Student records, passport photographs, and payment verification receipts are stored securely in isolated
          institutional storage accessible only to authorized school personnel and verified guardians. {schoolName} never
          sells or shares student or guardian data for third-party advertising.
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <h2 className="text-lg font-bold text-[#173B67] dark:text-white">3. Institutional Contact</h2>
        <p>
          For any privacy inquiry or record correction request, please contact the {schoolName} office directly
          {address ? ` at ${address}` : ""}
          {phone ? ` (Phone: ${phone})` : ""}
          {email ? ` or email ${email}` : ""}.
        </p>
      </section>
    </div>
  );
}
