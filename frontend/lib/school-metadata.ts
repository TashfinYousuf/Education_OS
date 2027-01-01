import type { Metadata } from "next";
import { headers } from "next/headers";
import {
  fetchPublicBootstrapForMetadata,
  resolvePublicMediaUrl,
  type PublicSiteBootstrap,
} from "@/lib/website-api";

export const SCHOOL_SUBPAGE_SEO: Record<
  string,
  { labelEn: string; labelBn: string; descEn: (name: string) => string }
> = {
  "/about": {
    labelEn: "About School",
    labelBn: "প্রতিষ্ঠান পরিচিতি",
    descEn: (name) =>
      `Institutional overview, campus environment, and educational philosophy of ${name}.`,
  },
  "/mission-vision": {
    labelEn: "Mission & Vision",
    labelBn: "লক্ষ্য ও রূপকল্প",
    descEn: (name) =>
      `Mission statement, educational vision, and core institutional values of ${name}.`,
  },
  "/principal-message": {
    labelEn: "Principal's Message",
    labelBn: "অধ্যক্ষের বার্তা",
    descEn: (name) =>
      `Official welcome message and academic commitment from the leadership of ${name}.`,
  },
  "/administration": {
    labelEn: "Administration & Leadership",
    labelBn: "প্রশাসন ও নেতৃত্ব",
    descEn: (name) =>
      `Verified school leadership, administration team, and governance directory at ${name}.`,
  },
  "/academics": {
    labelEn: "Academics & Routines",
    labelBn: "একাডেমিক কার্যক্রম",
    descEn: (name) =>
      `Academic curriculum, classes, routines, and learning standards at ${name}.`,
  },
  "/programs": {
    labelEn: "Academic Programs",
    labelBn: "একাডেমিক প্রোগ্রাম",
    descEn: (name) =>
      `Structured grade levels, academic programs, and co-curricular initiatives at ${name}.`,
  },
  "/class-routine": {
    labelEn: "Class Routine",
    labelBn: "ক্লাস রুটিন",
    descEn: (name) =>
      `Published class-wise timetable and shift schedule for students at ${name}.`,
  },
  "/exam-schedule": {
    labelEn: "Examination Schedule",
    labelBn: "পরীক্ষার সময়সূচি",
    descEn: (name) =>
      `Term assessments, examination schedules, and academic evaluation dates at ${name}.`,
  },
  "/marks-distribution": {
    labelEn: "Marks Distribution",
    labelBn: "নম্বর বণ্টন",
    descEn: (name) =>
      `Subject-wise assessment framework and marks distribution guidelines at ${name}.`,
  },
  "/admissions": {
    labelEn: "Admissions",
    labelBn: "ভর্তি তথ্য",
    descEn: (name) =>
      `Admission circular, eligibility requirements, and inquiry submission for ${name}.`,
  },
  "/fee-structure": {
    labelEn: "Fee Structure",
    labelBn: "বেতন ও ফি কাঠামো",
    descEn: (name) =>
      `Published class-wise tuition and admission fee schedule for ${name}.`,
  },
  "/teachers": {
    labelEn: "Teacher Directory",
    labelBn: "শিক্ষকমণ্ডলী",
    descEn: (name) =>
      `Verified faculty and teaching directory published by ${name}.`,
  },
  "/notices": {
    labelEn: "Notice Board",
    labelBn: "নোটিশ বোর্ড",
    descEn: (name) =>
      `Official announcements, circulars, and academic notices from ${name}.`,
  },
  "/events": {
    labelEn: "School Events",
    labelBn: "অনুষ্ঠান ও কার্যক্রম",
    descEn: (name) =>
      `Upcoming academic calendars, school events, and institutional programs at ${name}.`,
  },
  "/careers": {
    labelEn: "Careers & Recruitment",
    labelBn: "ক্যারিয়ার ও নিয়োগ",
    descEn: (name) =>
      `Current teaching and administrative career opportunities at ${name}. Apply online or submit your CV.`,
  },
  "/gallery": {
    labelEn: "Campus Gallery",
    labelBn: "ক্যাম্পাস গ্যালারি",
    descEn: (name) =>
      `Verified campus photography, classrooms, and institutional activity albums of ${name}.`,
  },
  "/parent-portal": {
    labelEn: "Parent & Student Portal",
    labelBn: "অভিভাবক ও শিক্ষার্থী পোর্টাল",
    descEn: (name) =>
      `Secure Education OS access for parents and students of ${name}.`,
  },
  "/contact": {
    labelEn: "Contact",
    labelBn: "যোগাযোগ",
    descEn: (name) =>
      `Campus address, office hours, verified contact numbers, and admissions desk of ${name}.`,
  },
};

export function normalizeSchoolSubpath(rawPathname: string | null | undefined): string {
  if (!rawPathname) return "/";
  const withoutQuery = rawPathname.split("?")[0].split("#")[0].trim();
  if (!withoutQuery || withoutQuery === "/") return "/";
  return withoutQuery.startsWith("/") ? withoutQuery.replace(/\/+$/, "") || "/" : `/${withoutQuery}`;
}

export async function generateSchoolSubpageMetadata(
  slug: string,
  titleOrBuilder:
    | string
    | ((site: PublicSiteBootstrap | null, institutionName: string) => Metadata),
  explicitSubpath?: string
): Promise<Metadata> {
  const hdrs = await headers();
  const previewToken = hdrs.get("x-educationos-preview-token");
  const canonicalHostHdr = hdrs.get("x-educationos-canonical-host");
  const pathnameHdr = hdrs.get("x-educationos-pathname");
  const preventIndexing = hdrs.get("x-educationos-prevent-indexing") === "1";

  const site = await fetchPublicBootstrapForMetadata(slug, previewToken);
  const brand = site?.brand_identity || {};
  const seo = site?.seo_settings || {};
  const name = brand.school_name || "Institution";
  const subpath = normalizeSchoolSubpath(explicitSubpath || pathnameHdr);

  const canonicalDomain =
    canonicalHostHdr || seo.canonical_domain || site?.domain?.canonical_hostname;
  const pageUrl = canonicalDomain
    ? `https://${canonicalDomain}${subpath === "/" ? "" : subpath}`
    : undefined;

  const built =
    typeof titleOrBuilder === "function"
      ? titleOrBuilder(site, name)
      : { title: `${titleOrBuilder} | ${name}` };

  const routeMeta = SCHOOL_SUBPAGE_SEO[subpath];
  const resolvedTitle =
    typeof built.title === "string"
      ? built.title
      : routeMeta
      ? `${routeMeta.labelEn} | ${name}`
      : name;
  const resolvedDesc =
    built.description ||
    (routeMeta ? routeMeta.descEn(name) : undefined) ||
    seo.meta_description_en ||
    `Official website of ${name}.`;
  const ogImg = canonicalDomain
    ? new URL("/opengraph-image", `https://${canonicalDomain}`).toString()
    : resolvePublicMediaUrl(
        seo.og_image_url || brand.hero_image_url || brand.logo_url,
        site?.slug || slug,
        previewToken
      );

  return {
    ...built,
    metadataBase: canonicalDomain ? new URL(`https://${canonicalDomain}`) : undefined,
    title: resolvedTitle,
    description: resolvedDesc,
    alternates: built.alternates || (pageUrl ? { canonical: pageUrl } : undefined),
    robots:
      site?.is_preview || subpath === "/parent-portal"
        ? { index: false, follow: false }
        : preventIndexing
        ? { index: false, follow: true }
        : { index: true, follow: true },
    openGraph: {
      title: resolvedTitle,
      description: resolvedDesc,
      type: "website",
      url: pageUrl,
      siteName: name,
      locale: "en_US",
      alternateLocale: ["bn_BD"],
      images: ogImg
        ? [{ url: ogImg, width: 1200, height: 630, type: "image/png", alt: resolvedTitle }]
        : undefined,
      ...(built.openGraph || {}),
    },
    twitter: {
      card: "summary_large_image",
      title: resolvedTitle,
      description: resolvedDesc,
      images: ogImg ? [ogImg] : undefined,
      ...(built.twitter || {}),
    },
  };
}
