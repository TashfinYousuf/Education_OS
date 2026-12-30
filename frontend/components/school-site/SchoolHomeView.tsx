"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  MapPin,
  MessageCircle,
  Phone,
  Pin,
  Quote,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useLanguage } from "@/components/providers";
import {
  buildWhatsAppHref,
  formatPublicDate,
  trackSchoolConversion,
  type PublicSiteBootstrap,
} from "@/lib/website-api";
import HeroSlider from "@/components/school-site/HeroSlider";
import { RevealOnScroll, StaggerCard } from "@/components/school-site/MotionPrimitives";
import { useSchoolSiteContext } from "@/components/school-site/SchoolSiteContext";

export default function SchoolHomeView({ site }: { site: PublicSiteBootstrap }) {
  const { language } = useLanguage();
  const isBn = language === "BN";
  const { basePath, previewToken, href, mediaUrl } = useSchoolSiteContext(site.slug);

  const brand = site.brand_identity || {};
  const home = site.home_sections || {};
  const academics = site.academics_sections || {};
  const admission = site.admission_sections || {};
  const visibility = home.visibility || {};
  const show = (key: string) => visibility[key] !== false;

  const schoolName = (isBn && brand.school_name_bn) || brand.school_name || "Institutional Website";
  const analyticsEnabled = Boolean(brand.analytics_enabled);

  const whatsappHref = buildWhatsAppHref(
    brand.whatsapp_phone || brand.primary_phone,
    isBn
      ? `আসসালামু আলাইকুম, ${schoolName}-এর ভর্তি ২০২৬–২৭ সম্পর্কে জানতে চাই।`
      : `Hello, I would like information about Admissions for ${schoolName}.`
  );

  const classPrograms: any[] = Array.isArray(academics.class_programs)
    ? academics.class_programs
    : [];
  const admissionSteps: any[] = Array.isArray(home.admission_steps)
    ? home.admission_steps
    : [];
  const whyChooseItems: any[] = Array.isArray(home.why_choose_items)
    ? home.why_choose_items
    : [];
  const specialPrograms: any[] = Array.isArray(home.special_programs)
    ? home.special_programs
    : [];

  const principalRecord = site.featured_principal;
  const principalFallback = home.principal_welcome || {};
  const principalName =
    (isBn ? principalRecord?.full_name_bn || principalRecord?.full_name : principalRecord?.full_name) ||
    (isBn ? principalFallback.name_bn || principalFallback.name : principalFallback.name) ||
    "";
  const principalRole =
    (isBn ? principalRecord?.role_title_bn || principalRecord?.role_title : principalRecord?.role_title) ||
    (isBn ? principalFallback.designation_bn || principalFallback.designation_en : principalFallback.designation_en) ||
    (isBn ? "অধ্যক্ষ" : "Principal");
  const principalMessage =
    (isBn ? principalRecord?.message_bn || principalRecord?.message : principalRecord?.message) ||
    (isBn ? principalFallback.message_bn || principalFallback.message_en : principalFallback.message_en) ||
    "";
  const principalPhoto = mediaUrl(principalRecord?.photo_url || principalFallback.photo_url);

  const upcomingEvents = Array.isArray(site.upcoming_events) ? site.upcoming_events : [];

  return (
    <div className="bg-white text-[var(--site-text,#263445)]">
      {/* 3. Hero: Real photography with controlled navy overlay & automated slideshow */}
      <HeroSlider
        site={site}
        basePath={basePath}
        previewToken={previewToken}
        isBn={isBn}
        whatsappHref={whatsappHref}
      />

      {/* 4. Trust Strip & Admission Announcement: White */}
      {show("announcement_bar") && (brand.admission_offer_summary || brand.admission_offer_summary_bn) && (
        <section className="bg-white border-b border-[var(--site-border,#E5E9EF)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[var(--site-emerald,#477C68)] text-white text-[10px] font-bold uppercase tracking-wider shrink-0">
                {isBn ? "ভর্তি ঘোষণা" : "Admissions Open"}
              </span>
              <p className="text-xs sm:text-sm font-semibold text-[var(--site-text,#263445)]">
                {isBn && brand.admission_offer_summary_bn
                  ? brand.admission_offer_summary_bn
                  : brand.admission_offer_summary}
              </p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <Link
                href={href("/fee-structure")}
                className="text-xs font-bold text-[var(--site-royal,#285C91)] hover:underline"
              >
                {isBn ? "ফি কাঠামো" : "Fee Structure"}
              </Link>
              <Link
                href={href("/admissions")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--site-navy,#173B67)] hover:bg-[var(--site-royal,#285C91)] text-white text-xs font-bold transition-colors"
              >
                <span>{isBn ? "আবেদন করুন" : "Inquire Now"}</span>
                <ArrowRight size={13} />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 5. Principal's Message & Institutional Introduction: Warm Ivory (#FAF9F5) */}
      {(show("introduction") || (show("principal_welcome") && (principalMessage || principalName))) && (
        <section className="bg-[var(--site-ivory,#FAF9F5)] border-b border-[var(--site-border,#E5E9EF)] py-16 space-y-14">
          {show("introduction") && (
            <RevealOnScroll className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-7 space-y-5">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--site-emerald,#477C68)]">
                  <span className="w-6 h-[2px] bg-[var(--site-gold,#D9A441)]" />
                  <span>{isBn ? "আমাদের পরিচয়" : "Institutional Introduction"}</span>
                </div>
                <h2 className="text-2xl sm:text-4xl font-bold text-[var(--site-navy,#173B67)] tracking-tight leading-tight">
                  {isBn ? home.intro_title_bn || home.intro_title_en : home.intro_title_en}
                </h2>
                <p className="text-sm sm:text-base text-[var(--site-text,#263445)]/90 leading-relaxed">
                  {isBn ? home.intro_body_bn || home.intro_body_en : home.intro_body_en}
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link
                    href={href("/about")}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--site-navy,#173B67)] hover:bg-[var(--site-royal,#285C91)] text-white text-xs font-bold transition-colors"
                  >
                    <span>{isBn ? "প্রতিষ্ঠান সম্পর্কে" : "About Our School"}</span>
                    <ArrowRight size={14} />
                  </Link>
                  <Link
                    href={href("/mission-vision")}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--site-royal,#285C91)] hover:underline"
                  >
                    <span>{isBn ? "লক্ষ্য ও রূপকল্প" : "Mission & Vision"}</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-white border border-[var(--site-border,#E5E9EF)] border-l-4 border-l-[var(--site-gold,#D9A441)] p-7 sm:p-8 space-y-4 shadow-sm">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--site-royal,#285C91)]">
                  <ShieldCheck size={15} className="text-[var(--site-emerald,#477C68)]" />
                  <span>{brand.technology_partner || "Education OS"}</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-[var(--site-navy,#173B67)] leading-snug">
                  {isBn ? home.smart_school_title_bn || home.smart_school_title_en : home.smart_school_title_en}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--site-muted,#64748B)] leading-relaxed">
                  {isBn ? home.smart_school_body_bn || home.smart_school_body_en : home.smart_school_body_en}
                </p>
                <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                  <div className="rounded-xl bg-[var(--site-soft-blue,#EEF4F9)] border border-[var(--site-border,#E5E9EF)] p-3">
                    <Bell size={15} className="text-[var(--site-royal,#285C91)] mb-1.5" />
                    <div className="font-semibold text-[var(--site-navy,#173B67)]">{isBn ? "লাইভ নোটিশ বোর্ড" : "Live Notices"}</div>
                  </div>
                  <div className="rounded-xl bg-[var(--site-soft-blue,#EEF4F9)] border border-[var(--site-border,#E5E9EF)] p-3">
                    <BookOpen size={15} className="text-[var(--site-emerald,#477C68)] mb-1.5" />
                    <div className="font-semibold text-[var(--site-navy,#173B67)]">{isBn ? "রুটিন ও ফলাফল" : "Routines & Results"}</div>
                  </div>
                </div>
              </div>
            </RevealOnScroll>
          )}

          {show("principal_welcome") && (principalMessage || principalName) && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <RevealOnScroll className="rounded-3xl bg-white border border-[var(--site-border,#E5E9EF)] shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-4 bg-[var(--site-soft-blue,#EEF4F9)] p-8 flex flex-col items-center justify-center text-center space-y-4 border-b lg:border-b-0 lg:border-r border-[var(--site-border,#E5E9EF)]">
                  <div className="w-28 h-28 rounded-full border-2 border-[var(--site-gold,#D9A441)] bg-[var(--site-navy,#173B67)] overflow-hidden flex items-center justify-center shadow-sm">
                    {principalPhoto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={principalPhoto}
                        alt={principalName || principalRole}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <UserCheck size={38} className="text-[var(--site-gold,#D9A441)]" />
                    )}
                  </div>
                  <div className="space-y-1">
                    {principalName && (
                      <h3 className="font-bold text-lg text-[var(--site-navy,#173B67)]">{principalName}</h3>
                    )}
                    <p className="text-xs font-semibold text-[var(--site-emerald,#477C68)]">{principalRole}</p>
                    {principalRecord?.qualification && (
                      <p className="text-[11px] text-[var(--site-muted,#64748B)]">{principalRecord.qualification}</p>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-8 p-8 sm:p-10 space-y-4 flex flex-col justify-center">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--site-royal,#285C91)]">
                    <Quote size={14} className="text-[var(--site-gold,#D9A441)]" />
                    <span>
                      {isBn
                        ? principalFallback.title_bn || "অধ্যক্ষের শুভেচ্ছা বার্তা"
                        : principalFallback.title_en || "Principal's Welcome"}
                    </span>
                  </div>
                  <blockquote className="text-sm sm:text-base text-[var(--site-text,#263445)] leading-relaxed">
                    {principalMessage}
                  </blockquote>
                  <div className="pt-2">
                    <Link
                      href={href("/principal-message")}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--site-emerald,#477C68)] hover:underline"
                    >
                      <span>{isBn ? "সম্পূর্ণ বার্তা ও নেতৃত্ব পরিচিতি" : "Read Full Principal's Message"}</span>
                      <ArrowRight size={13} />
                    </Link>
                  </div>
                </div>
              </RevealOnScroll>
            </div>
          )}
        </section>
      )}

      {/* 6. Institutional Pillars: Soft Blue (#EEF4F9) */}
      {show("why_choose") && whyChooseItems.length > 0 && (
        <section className="bg-[var(--site-soft-blue,#EEF4F9)] border-b border-[var(--site-border,#E5E9EF)] py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <RevealOnScroll className="max-w-2xl mb-10 space-y-2">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--site-emerald,#477C68)]">
                {isBn ? "আমাদের বৈশিষ্ট্য" : "Institutional Pillars"}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[var(--site-navy,#173B67)]">
                {isBn ? `কেন ${schoolName}?` : `Why Families Choose ${schoolName}`}
              </h2>
            </RevealOnScroll>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {whyChooseItems.map((item, idx) => (
                <StaggerCard key={idx} index={idx}>
                  <div className="h-full rounded-2xl bg-white border border-[var(--site-border,#E5E9EF)] hover:border-[var(--site-gold,#D9A441)] p-6 space-y-3 shadow-xs transition-colors">
                    <div className="w-10 h-10 rounded-xl bg-[var(--site-navy,#173B67)] text-[var(--site-gold,#D9A441)] flex items-center justify-center font-bold text-xs">
                      0{idx + 1}
                    </div>
                    <h3 className="font-bold text-base text-[var(--site-navy,#173B67)]">
                      {isBn ? item.title_bn || item.title_en : item.title_en}
                    </h3>
                    <p className="text-xs text-[var(--site-muted,#64748B)] leading-relaxed">
                      {isBn ? item.detail_bn || item.detail_en : item.detail_en}
                    </p>
                  </div>
                </StaggerCard>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 7. Academic Programs: White (#FFFFFF) */}
      {show("academic_programs") && classPrograms.length > 0 && (
        <section className="bg-white border-b border-[var(--site-border,#E5E9EF)] py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <RevealOnScroll className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--site-emerald,#477C68)]">
                  {isBn ? "পাঠ্যক্রম ও শ্রেণিসমূহ" : "Academic Programs"}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-[var(--site-navy,#173B67)] mt-1">
                  {isBn
                    ? brand.admission_classes_bn || "শ্রেণিভিত্তিক শিক্ষা কার্যক্রম"
                    : brand.admission_classes || "Class-Wise Academic Progression"}
                </h2>
              </div>
              <Link
                href={href("/programs")}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--site-royal,#285C91)] hover:text-[var(--site-navy,#173B67)]"
              >
                <span>{isBn ? "সকল প্রোগ্রাম ও পাঠ্যক্রম" : "View all programs"}</span>
                <ArrowRight size={15} />
              </Link>
            </RevealOnScroll>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {classPrograms.map((prog, idx) => (
                <StaggerCard key={`${prog.class_name}-${idx}`} index={idx}>
                  <div className="h-full rounded-2xl bg-[var(--site-ivory,#FAF9F5)] border border-[var(--site-border,#E5E9EF)] p-5 hover:border-[var(--site-gold,#D9A441)] hover:bg-white transition-all space-y-2.5">
                    <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-white text-[var(--site-emerald,#477C68)] border border-[var(--site-emerald,#477C68)]/25">
                      {prog.stage}
                    </span>
                    <h3 className="font-bold text-lg text-[var(--site-navy,#173B67)]">
                      {isBn && prog.name_bn ? prog.name_bn : prog.class_name}
                    </h3>
                    <p className="text-xs text-[var(--site-muted,#64748B)] leading-relaxed">
                      {isBn && prog.summary_bn ? prog.summary_bn : prog.summary_en}
                    </p>
                  </div>
                </StaggerCard>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 8. Special Programs: Pale Gold / Warm Ivory (no dark heavy section) */}
      {show("special_programs") && specialPrograms.length > 0 && (
        <section className="bg-[var(--site-ivory,#FAF9F5)] border-b border-[var(--site-border,#E5E9EF)] py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <RevealOnScroll className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--site-royal,#285C91)]">
                  {isBn ? "বিশেষ শিক্ষা কার্যক্রম" : "Co-Curricular & Enrichment"}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-[var(--site-navy,#173B67)] mt-1">
                  {isBn ? "বিশেষ একাডেমিক ও সহশিক্ষা প্রোগ্রাম" : "Special Academic Programs"}
                </h2>
              </div>
              <Link
                href={href("/academics")}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--site-navy,#173B67)] hover:text-[var(--site-royal,#285C91)]"
              >
                <span>{isBn ? "একাডেমিক পাতায় যান" : "Explore Academics"}</span>
                <ArrowRight size={14} />
              </Link>
            </RevealOnScroll>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {specialPrograms.map((sp, idx) => (
                <StaggerCard key={idx} index={idx}>
                  <div className="h-full rounded-2xl bg-white border border-[#E5E9EF] border-t-4 border-t-[var(--site-gold,#D9A441)] hover:shadow-sm p-6 space-y-3 transition-shadow">
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-[#FAF9F5] border border-[#D9A441]/35 text-[var(--site-navy,#173B67)]">
                      <Sparkles size={11} className="text-[var(--site-gold,#D9A441)]" />
                      <span>{isBn ? sp.tag_bn || sp.tag_en : sp.tag_en}</span>
                    </div>
                    <h3 className="font-bold text-lg text-[var(--site-navy,#173B67)]">
                      {isBn ? sp.title_bn || sp.title_en : sp.title_en}
                    </h3>
                    <p className="text-xs text-[var(--site-muted,#64748B)] leading-relaxed">
                      {isBn ? sp.summary_bn || sp.summary_en : sp.summary_en}
                    </p>
                  </div>
                </StaggerCard>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 9. Campus & Gallery Showcase: White photography-led composition */}
      {show("gallery") && (
        <section className="bg-white border-b border-[var(--site-border,#E5E9EF)] py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <RevealOnScroll className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--site-emerald,#477C68)]">
                  {isBn ? "ক্যাম্পাস ও শ্রেণিকক্ষ" : "Campus Environment"}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-[var(--site-navy,#173B67)] mt-1">
                  {isBn ? "আমাদের ক্যাম্পাস গ্যালারি" : "Campus & Gallery Showcase"}
                </h2>
              </div>
              <Link
                href={href("/gallery")}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--site-royal,#285C91)] hover:text-[var(--site-navy,#173B67)]"
              >
                <span>{isBn ? "সম্পূর্ণ গ্যালারি" : "Open full gallery"}</span>
                <ArrowRight size={15} />
              </Link>
            </RevealOnScroll>

            {site.featured_albums.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                {site.featured_albums.map((alb, idx) => {
                  const cover = mediaUrl(alb.cover_image_url);
                  const colSpan = idx === 0 && site.featured_albums.length >= 2 ? "md:col-span-6" : "md:col-span-3";
                  return (
                    <StaggerCard key={alb.id} index={idx} className={colSpan}>
                      <Link
                        href={href("/gallery")}
                        className="block h-full group rounded-2xl overflow-hidden border border-[var(--site-border,#E5E9EF)] bg-[var(--site-ivory,#FAF9F5)] hover:shadow-sm transition-all"
                      >
                        <div className="h-60 bg-[var(--site-soft-blue,#EEF4F9)] overflow-hidden flex items-center justify-center">
                          {cover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={cover}
                              alt={alb.title}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <ImageIcon size={32} className="text-[var(--site-muted,#64748B)]/50" />
                          )}
                        </div>
                        <div className="p-5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--site-emerald,#477C68)]">
                            {alb.category.replace(/_/g, " ")}
                          </div>
                          <div className="font-bold text-base text-[var(--site-navy,#173B67)] mt-1">
                            {isBn && alb.title_bn ? alb.title_bn : alb.title}
                          </div>
                        </div>
                      </Link>
                    </StaggerCard>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--site-border,#E5E9EF)] bg-[var(--site-ivory,#FAF9F5)] p-8 text-center space-y-2">
                <ImageIcon size={28} className="mx-auto text-[var(--site-muted,#64748B)]" />
                <p className="text-sm font-semibold text-[var(--site-navy,#173B67)]">
                  {isBn
                    ? "অনুমোদিত ক্যাম্পাস ও শ্রেণিকক্ষের আলোকচিত্র শীঘ্রই প্রকাশিত হবে।"
                    : "Verified campus and classroom photographs are being published by school administration."}
                </p>
                <p className="text-xs text-[var(--site-muted,#64748B)]">
                  {isBn
                    ? "শিক্ষার্থীদের গোপনীয়তা রক্ষার্থে কেবল প্রশাসনিকভাবে অনুমোদিত প্রকৃত ছবিই প্রদর্শিত হয়।"
                    : "Only authentic, privacy-cleared institutional photography is displayed here."}
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 10. Academic Information Hub & Live Official Notices: Soft Blue (#EEF4F9) */}
      {(show("academic_info") || show("notices")) && (
        <section className="bg-[var(--site-soft-blue,#EEF4F9)] border-b border-[var(--site-border,#E5E9EF)] py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            {show("academic_info") && (
              <RevealOnScroll className="space-y-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-[var(--site-royal,#285C91)]">
                    {isBn ? "একাডেমিক তথ্য কেন্দ্র" : "Academic Information Center"}
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[var(--site-navy,#173B67)] mt-1">
                    {isBn ? "জরুরি একাডেমিক ও প্রশাসনিক তথ্য" : "Essential Academic & Admissions Resources"}
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  {[
                    {
                      subpath: "/class-routine",
                      icon: Calendar,
                      titleEn: "Class Routine",
                      titleBn: "ক্লাস রুটিন",
                      descEn: "Class, section & shift timetables",
                      descBn: "শ্রেণি ও শিফট অনুযায়ী সময়সূচি",
                    },
                    {
                      subpath: "/exam-schedule",
                      icon: ClipboardList,
                      titleEn: "Exam Schedule",
                      titleBn: "পরীক্ষার সময়সূচি",
                      descEn: "Term exam dates & room assignments",
                      descBn: "টার্ম পরীক্ষার তারিখ ও কক্ষ",
                    },
                    {
                      subpath: "/marks-distribution",
                      icon: FileSpreadsheet,
                      titleEn: "Marks Distribution",
                      titleBn: "নম্বর বণ্টন",
                      descEn: "Subject-wise written, MCQ & pass marks",
                      descBn: "বিষয়ভিত্তিক নম্বর ও পাস মার্কস",
                    },
                    {
                      subpath: "/fee-structure",
                      icon: CreditCard,
                      titleEn: "Fee Structure",
                      titleBn: "ফি কাঠামো",
                      descEn: "Class-wise tuition & waiver details",
                      descBn: "শ্রেণিভিত্তিক বেতন ও ছাড়ের তথ্য",
                    },
                    {
                      subpath: "/events",
                      icon: Award,
                      titleEn: "School Events",
                      titleBn: "অনুষ্ঠান ও ক্যালেন্ডার",
                      descEn: upcomingEvents.length
                        ? `${upcomingEvents.length} upcoming event(s)`
                        : "Cultural, sports & academic calendar",
                      descBn: "সাংস্কৃতিক, ক্রীড়া ও বার্ষিক অনুষ্ঠান",
                    },
                  ].map((card, idx) => {
                    const Icon = card.icon;
                    return (
                      <Link
                        key={card.subpath}
                        href={href(card.subpath)}
                        className="group rounded-2xl bg-white border border-[var(--site-border,#E5E9EF)] hover:border-[var(--site-royal,#285C91)]/50 p-5 space-y-2.5 shadow-xs hover:shadow-sm transition-all"
                      >
                        <div className="w-10 h-10 rounded-xl bg-[var(--site-ivory,#FAF9F5)] border border-[var(--site-border,#E5E9EF)] text-[var(--site-navy,#173B67)] group-hover:bg-[var(--site-navy,#173B67)] group-hover:text-[var(--site-gold,#D9A441)] flex items-center justify-center transition-colors">
                          <Icon size={18} />
                        </div>
                        <h3 className="font-bold text-sm text-[var(--site-navy,#173B67)]">
                          {isBn ? card.titleBn : card.titleEn}
                        </h3>
                        <p className="text-[11px] text-[var(--site-muted,#64748B)] leading-relaxed">
                          {isBn ? card.descBn : card.descEn}
                        </p>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--site-royal,#285C91)] group-hover:gap-2 transition-all">
                          <span>{isBn ? "দেখুন" : `Open ${idx === 4 ? "Events" : "View"}`}</span>
                          <ArrowRight size={12} />
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </RevealOnScroll>
            )}

            {show("notices") && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-[#2B5446]">
                      {isBn ? "অফিশিয়াল বিজ্ঞপ্তি" : "Official Announcements"}
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-bold text-[var(--site-navy,#173B67)] mt-1">
                      {isBn ? "সর্বশেষ নোটিশ বোর্ড" : "Latest School Notices"}
                    </h2>
                  </div>
                  <Link
                    href={href("/notices")}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2B5446] hover:text-[var(--site-navy,#173B67)]"
                  >
                    <span>{isBn ? "সকল নোটিশ দেখুন" : "View all notices"}</span>
                    <ArrowRight size={15} />
                  </Link>
                </div>

                {site.latest_notices.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--site-border,#E5E9EF)] bg-white p-8 text-center text-sm text-[var(--site-muted,#64748B)]">
                    {isBn
                      ? "বর্তমানে কোনো প্রকাশিত পাবলিক নোটিশ নেই।"
                      : "No public notices are currently published."}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {site.latest_notices.map((n, idx) => (
                      <StaggerCard key={n.id} index={idx}>
                        <article className="h-full rounded-2xl bg-white border border-[var(--site-border,#E5E9EF)] p-6 shadow-xs hover:shadow-sm transition-shadow flex flex-col justify-between gap-4">
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider">
                              <span className="px-2.5 py-0.5 rounded-full bg-[var(--site-soft-blue,#EEF4F9)] text-[var(--site-navy,#173B67)]">
                                {n.category}
                              </span>
                              {n.is_pinned && (
                                <span className="inline-flex items-center gap-1 text-[var(--site-crimson,#B83A3A)]">
                                  <Pin size={12} /> {isBn ? "পিন করা" : "Pinned"}
                                </span>
                              )}
                            </div>
                            <h3 className="font-bold text-base text-[var(--site-navy,#173B67)] leading-snug">{n.title}</h3>
                            <p className="text-sm text-[var(--site-muted,#64748B)] line-clamp-3 leading-relaxed">
                              {n.content}
                            </p>
                          </div>
                          <div className="pt-3 border-t border-[var(--site-border,#E5E9EF)] flex items-center justify-between text-xs text-[var(--site-muted,#64748B)]">
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar size={13} />
                              {formatPublicDate(n.published_at)}
                            </span>
                            <Link
                              href={href("/notices")}
                              aria-label={`${isBn ? "নোটিশ পড়ুন" : "Open notice"}: ${n.title}`}
                              className="font-semibold text-[#2B5446] hover:underline"
                            >
                              {isBn ? "নোটিশ পড়ুন" : "Open notice"}
                            </Link>
                          </div>
                        </article>
                      </StaggerCard>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 11. Admission Conversion CTA (Deep Navy) & Parent Portal CTA: White */}
      <section className="bg-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {show("admissions") && (
            <RevealOnScroll className="space-y-8">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--site-emerald,#477C68)]">
                  {isBn ? admission.session_label_bn || "ভর্তি প্রক্রিয়া" : admission.session_label || "Admission Process"}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-[var(--site-navy,#173B67)] mt-1">
                  {isBn ? "সহজ ৩ ধাপে ভর্তি প্রক্রিয়া" : "Three Clear Steps to Enrollment"}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {admissionSteps.map((st, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-[var(--site-ivory,#FAF9F5)] border border-[var(--site-border,#E5E9EF)] p-6 space-y-3"
                  >
                    <div className="w-9 h-9 rounded-full bg-[var(--site-navy,#173B67)] text-[var(--site-gold,#D9A441)] font-bold text-sm flex items-center justify-center">
                      {st.step || idx + 1}
                    </div>
                    <h3 className="font-bold text-lg text-[var(--site-navy,#173B67)]">
                      {isBn ? st.title_bn || st.title_en : st.title_en}
                    </h3>
                    <p className="text-sm text-[var(--site-muted,#64748B)] leading-relaxed">
                      {isBn ? st.detail_bn || st.detail_en : st.detail_en}
                    </p>
                  </div>
                ))}
              </div>

              {/* 11. Dedicated Deep Navy Admission CTA Band */}
              <div className="rounded-3xl bg-[var(--site-navy,#173B67)] text-white p-8 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 border-b-4 border-[var(--site-gold,#D9A441)]">
                <div className="space-y-2 max-w-2xl">
                  <h3 className="text-2xl font-bold text-white">
                    {isBn ? "ভর্তি ও ক্যাম্পাস পরিদর্শনের জন্য যোগাযোগ করুন" : "Ready to Inquire or Visit Campus?"}
                  </h3>
                  <p className="text-sm text-[#EEF4F9]/90 flex flex-wrap items-center gap-x-4 gap-y-1">
                    {(brand.address || brand.address_bn) && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={14} className="text-[var(--site-gold,#D9A441)]" />
                        {isBn && brand.address_bn ? brand.address_bn : brand.address}
                      </span>
                    )}
                    {brand.primary_phone && (
                      <span className="inline-flex items-center gap-1.5">
                        <Phone size={14} className="text-[var(--site-gold,#D9A441)]" />
                        {brand.primary_phone}
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link
                    href={href("/admissions")}
                    className="px-6 py-3 rounded-xl bg-[var(--site-gold,#D9A441)] hover:opacity-95 text-[var(--site-navy,#173B67)] font-bold text-sm inline-flex items-center gap-2 transition-opacity"
                  >
                    <span>{isBn ? "ভর্তি অনুসন্ধান ফর্ম" : "Open Inquiry Form"}</span>
                    <ArrowRight size={15} />
                  </Link>
                  {whatsappHref && (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackSchoolConversion("whatsapp_click", { surface: "admission_banner" }, analyticsEnabled)
                      }
                      className="px-5 py-3 rounded-xl bg-[var(--site-emerald,#477C68)] hover:opacity-95 text-white font-semibold text-sm inline-flex items-center gap-2 transition-opacity"
                    >
                      <MessageCircle size={15} />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>
            </RevealOnScroll>
          )}

          {/* Parent & Student Portal CTA */}
          {show("parent_portal") && (
            <RevealOnScroll className="rounded-3xl bg-[var(--site-soft-blue,#EEF4F9)] border border-[var(--site-border,#E5E9EF)] p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-8 space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--site-royal,#285C91)]">
                  <Layers size={14} />
                  <span>{isBn ? "অভিভাবক ও শিক্ষার্থী পোর্টাল" : "Education OS Digital Portal"}</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-[var(--site-navy,#173B67)]">
                  {isBn
                    ? "অভিভাবক, শিক্ষার্থী ও শিক্ষকদের নিরাপদ ডিজিটাল পোর্টাল"
                    : "Dedicated Parent, Student & Faculty Portal"}
                </h2>
                <p className="text-sm text-[var(--site-text,#263445)]/85 leading-relaxed max-w-2xl">
                  {isBn
                    ? "সন্তানের দৈনিক হাজিরা, পরীক্ষার ফলাফল, ক্লাস রুটিন, নোটিশ এবং বেতন রসিদ নিরাপদে দেখতে আপনার প্রতিষ্ঠানের পোর্টালে লগইন করুন।"
                    : "Access attendance summaries, digital report cards, class routines, fee receipts, and official school circulars securely through your verified Education OS account."}
                </p>
              </div>
              <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-3">
                <Link
                  href={href("/parent-portal")}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[var(--site-navy,#173B67)] hover:bg-[var(--site-royal,#285C91)] text-white text-xs sm:text-sm font-bold transition-colors"
                >
                  <GraduationCap size={16} className="text-[var(--site-gold,#D9A441)]" />
                  <span>{isBn ? "পোর্টাল তথ্য দেখুন" : "Open Parent Portal"}</span>
                </Link>
                <Link
                  href="https://educationosbd.com/login?tab=guardian"
                  onClick={() =>
                    trackSchoolConversion("portal_login_click", { surface: "home_portal_cta" }, analyticsEnabled)
                  }
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white border border-[var(--site-border,#E5E9EF)] hover:bg-[var(--site-ivory,#FAF9F5)] text-[var(--site-navy,#173B67)] text-xs sm:text-sm font-bold transition-colors"
                >
                  <CheckCircle2 size={15} className="text-[var(--site-emerald,#477C68)]" />
                  <span>{isBn ? "সরাসরি লগইন" : "Direct Login"}</span>
                </Link>
              </div>
            </RevealOnScroll>
          )}
        </div>
      </section>
    </div>
  );
}
