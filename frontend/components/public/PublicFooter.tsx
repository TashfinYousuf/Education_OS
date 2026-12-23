"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, ShieldCheck, Mail, Phone, Heart } from "lucide-react";
import { useLanguage } from "@/components/providers";
import { LEGAL_POLICIES } from "@/lib/legal-policies";

export default function PublicFooter() {
  const { language, t } = useLanguage();
  const bn = language === "BN";
  const legalLinks = [
    ...Object.values(LEGAL_POLICIES).map((policy) => ({
      href: policy.path,
      label: bn
        ? ({ privacy: "গোপনীয়তা নীতি", terms: "সেবার শর্তাবলি", refund: "রিফান্ড নীতি", cancellation: "বাতিলকরণ নীতি" }[policy.id])
        : policy.shortLabel,
      pending: policy.status !== "PUBLISHED",
    })),
    { href: "/legal/payment", label: bn ? "পেমেন্ট নীতি" : "Payment Policy", pending: true },
  ];

  const groups = [
    {
      title: bn ? "সমাধান" : "Solutions",
      links: [
        ["/solutions/schools", bn ? "স্কুল" : "Schools"],
        ["/solutions/colleges", bn ? "কলেজ" : "Colleges"],
        ["/solutions/academies", bn ? "কোচিং ও একাডেমি" : "Coaching & Academies"],
        ["/features", bn ? "ফিচারসমূহ" : "Platform capabilities"],
      ],
    },
    {
      title: bn ? "প্ল্যাটফর্ম" : "Platform",
      links: [
        ["/pricing", bn ? "মূল্য ও ROI ক্যালকুলেটর" : "Pricing & ROI"],
        ["/technology", bn ? "প্রযুক্তি ও আর্কিটেকচার" : "Technology & architecture"],
        ["/security", bn ? "নিরাপত্তা ও গোপনীয়তা" : "Security & privacy"],
        ["/docs", bn ? "ডকুমেন্টেশন" : "Documentation"],
        ["/help", bn ? "সহায়তা কেন্দ্র" : "Help centre"],
      ],
    },
  ] as const;

  return (
    <footer className="border-t border-border bg-card text-card-foreground">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-5 lg:col-span-1">
            <Link href="/" className="inline-flex items-center gap-3" aria-label="EducationOS home">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
                <BookOpen size={23} strokeWidth={2.2} />
              </span>
              <span className="text-xl font-extrabold tracking-tight">
                Education<span className="text-primary">OS</span>
              </span>
            </Link>
            <p className="max-w-sm text-sm leading-7 text-muted-foreground">
              {bn
                ? "বাংলাদেশের স্কুল, কলেজ ও কোচিং প্রতিষ্ঠানের ভর্তি, একাডেমিক কার্যক্রম, অর্থ ব্যবস্থাপনা এবং অভিভাবক যোগাযোগকে একটি সমন্বিত প্ল্যাটফর্মে পরিচালনার প্রযুক্তি।"
                : "An integrated operating platform for schools, colleges and coaching institutions to manage admissions, academic operations, finance and parent communication."}
            </p>
            <div className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-primary" />
              <span>{bn ? "প্রতিষ্ঠানভিত্তিক ডেটা বিচ্ছিন্নতা ও ভূমিকা-ভিত্তিক অ্যাক্সেস নিয়ন্ত্রণ।" : "Institution-scoped data isolation and role-based access controls."}</span>
            </div>
          </div>

          {groups.map((group) => (
            <div key={group.title} className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-foreground">{group.title}</h3>
              <ul className="space-y-3">
                {group.links.map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} className="text-sm text-muted-foreground transition-colors hover:text-primary">{label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div className="space-y-5">
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-foreground">{bn ? "আইন ও নীতিমালা" : "Policies & governance"}</h3>
              <ul className="space-y-3">
                {legalLinks.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="inline-flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary">
                      {item.label}
                      {item.pending && <span className="text-[10px] text-amber-600 dark:text-amber-400">{bn ? "পর্যালোচনাধীন" : "Review pending"}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-3 border-t border-border pt-4">
              <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-foreground">{bn ? "যোগাযোগ" : "Contact"}</h3>
              <a href="mailto:admin@educationosbd.com" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><Mail size={15}/>admin@educationosbd.com</a>
              <a href="tel:+8801705587837" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><Phone size={15}/>+880 1705-587837</a>
              <Link href="/contact" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">{bn ? "ডেমো বা সহায়তা অনুরোধ করুন" : "Request a demo or support"}<ArrowUpRight size={14}/></Link>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} EducationOS. {t("footer.rights")}</p>
          <p className="inline-flex items-center gap-1">{bn ? "শিক্ষাপ্রতিষ্ঠানের অগ্রগতির জন্য তৈরি" : "Built for better-run institutions"} <Heart size={12} className="fill-rose-500 text-rose-500"/></p>
        </div>
        <p className="mt-4 text-[11px] leading-5 text-muted-foreground">
          {bn
            ? "EducationOS একটি স্বতন্ত্র প্রযুক্তি প্ল্যাটফর্ম; এটি কোনো সরকারি শিক্ষা বোর্ড বা মন্ত্রণালয়ের অনুমোদন বা অংশীদারিত্ব দাবি করে না।"
            : "EducationOS is an independent technology platform and does not claim government affiliation, endorsement or partnership."}
        </p>
      </div>
    </footer>
  );
}
