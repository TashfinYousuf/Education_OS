"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Phone,
  Mail,
  MapPin,
  Menu,
  X,
  ArrowRight,
  MessageCircle,
  ShieldCheck,
  GraduationCap,
  Globe,
  ChevronDown,
  Eye,
  Clock,
  ExternalLink,
} from "lucide-react";
import { useLanguage } from "@/components/providers";
import {
  buildSchoolHref,
  buildWhatsAppHref,
  resolvePublicMediaUrl,
  sanitizeHexColor,
  sanitizeSafeHttpUrl,
  trackSchoolConversion,
  type PublicSiteBootstrap,
} from "@/lib/website-api";
import { SchoolMotionProvider } from "@/components/school-site/MotionPrimitives";
import { SchoolSiteProvider } from "@/components/school-site/SchoolSiteContext";
import ThemeToggle from "@/components/ThemeToggle";
import AdmissionPosterModal from "@/components/school-site/AdmissionPosterModal";

interface SchoolSiteShellProps {
  site: PublicSiteBootstrap;
  basePath?: string;
  previewToken?: string | null;
  children: React.ReactNode;
}

interface NavChild {
  subpath: string;
  labelEn: string;
  labelBn: string;
}

interface NavGroup {
  key: string;
  subpath?: string;
  labelEn: string;
  labelBn: string;
  children?: NavChild[];
}

export default function SchoolSiteShell({
  site,
  basePath,
  previewToken,
  children,
}: SchoolSiteShellProps) {
  const { language, toggleLanguage } = useLanguage();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileExpanded, setMobileExpanded] = useState<Record<string, boolean>>({});
  const [isScrolled, setIsScrolled] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const isBn = language === "BN";
  const brand = site.brand_identity || {};
  const theme = site.theme_config || {};
  const themeNavy = sanitizeHexColor(theme.primary_navy, "#173B67");
  const themeRoyal = sanitizeHexColor(theme.royal_blue, "#285C91");
  const themeGold = sanitizeHexColor(theme.accent_gold, "#D9A441");
  const themeIvory = sanitizeHexColor(theme.surface_ivory, "#FAF9F5");
  const themeEmerald = sanitizeHexColor(theme.accent_emerald, "#477C68");
  const themeCrimson = sanitizeHexColor(theme.accent_crimson, "#B83A3A");
  const themeSoftBlue = sanitizeHexColor(theme.soft_blue, "#EEF4F9");
  const themeText = sanitizeHexColor(theme.text_primary, "#263445");
  const themeMuted = sanitizeHexColor(theme.text_secondary, "#64748B");
  const themeBorder = sanitizeHexColor(theme.border_color, "#E5E9EF");
  const facebookHref = sanitizeSafeHttpUrl(brand.facebook_url);
  const youtubeHref = sanitizeSafeHttpUrl(brand.youtube_url);
  const schoolName = (isBn && brand.school_name_bn) || brand.school_name || "Institutional Website";
  const mapLinkHref =
    site.slug === "kidsshine"
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Nazrul Avenue, Kandirpar, Cumilla, Bangladesh")}`
      : sanitizeSafeHttpUrl(brand.map_link) ||
        (brand.google_place_id
          ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(schoolName)}&destination_place_id=${encodeURIComponent(String(brand.google_place_id))}`
          : brand.address || brand.address_bn
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${schoolName}, ${brand.address || brand.address_bn}, Bangladesh`)}`
            : null);
  const mapEmbedHref = sanitizeSafeHttpUrl(brand.map_embed_url, { httpsOnly: true });
  const shortCode = brand.short_code || schoolName.slice(0, 2).toUpperCase();
  const effectiveBasePath = basePath !== undefined ? basePath : `/school/${site.slug}`;
  const logoSrc = resolvePublicMediaUrl(brand.logo_url, site.slug, previewToken);
  const href = (subpath: string = "") => buildSchoolHref(effectiveBasePath, subpath, previewToken);

  const whatsappHref = buildWhatsAppHref(
    brand.whatsapp_phone || brand.primary_phone,
    isBn
      ? `আসসালামু আলাইকুম, ${schoolName}-এর ভর্তি সংক্রান্ত তথ্য জানতে চাই।`
      : `Hello, I would like admission information for ${schoolName}.`
  );
  const analyticsEnabled = Boolean(brand.analytics_enabled);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 36);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setOpenDropdown(null);
  }, [pathname]);

  // Load Google Fonts non-blocking after initial paint to keep mobile LCP fast
  useEffect(() => {
    if (typeof document === "undefined") return;
    const fontHref =
      "https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap";
    if (!document.querySelector(`link[href="${fontHref}"]`)) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = fontHref;
      document.head.appendChild(link);
    }
  }, []);

  const navGroups: NavGroup[] = [
    { key: "home", subpath: "", labelEn: "Home", labelBn: "হোম" },
    {
      key: "about",
      labelEn: "About",
      labelBn: "পরিচিতি",
      children: [
        { subpath: "/about", labelEn: "About School", labelBn: "প্রতিষ্ঠান পরিচিতি" },
        { subpath: "/mission-vision", labelEn: "Mission & Vision", labelBn: "লক্ষ্য ও রূপকল্প" },
        { subpath: "/principal-message", labelEn: "Principal's Message", labelBn: "অধ্যক্ষের বার্তা" },
        { subpath: "/administration", labelEn: "Administration", labelBn: "প্রশাসন ও নেতৃত্ব" },
      ],
    },
    {
      key: "academics",
      labelEn: "Academics",
      labelBn: "একাডেমিক",
      children: [
        { subpath: "/academics", labelEn: "Academic Overview", labelBn: "একাডেমিক সারসংক্ষেপ" },
        { subpath: "/programs", labelEn: "Programs & Curriculum", labelBn: "পাঠ্যক্রম ও প্রোগ্রাম" },
        { subpath: "/class-routine", labelEn: "Class Routine", labelBn: "ক্লাস রুটিন" },
        { subpath: "/exam-schedule", labelEn: "Examination Schedule", labelBn: "পরীক্ষার সময়সূচি" },
        { subpath: "/marks-distribution", labelEn: "Marks Distribution", labelBn: "নম্বর বণ্টন" },
      ],
    },
    {
      key: "admissions",
      labelEn: "Admissions",
      labelBn: "ভর্তি",
      children: [
        { subpath: "/admissions", labelEn: "Admission Information", labelBn: "ভর্তি তথ্য" },
        { subpath: "/admissions/apply", labelEn: "Apply Online", labelBn: "অনলাইন আবেদন" },
        { subpath: "/fee-structure", labelEn: "Fee Structure", labelBn: "ফি কাঠামো" },
      ],
    },
    {
      key: "campus",
      labelEn: "Campus Life",
      labelBn: "ক্যাম্পাস",
      children: [
        { subpath: "/notices", labelEn: "Notice Board", labelBn: "নোটিশ বোর্ড" },
        { subpath: "/events", labelEn: "Events & Calendar", labelBn: "অনুষ্ঠান ও ক্যালেন্ডার" },
        { subpath: "/gallery", labelEn: "Photo & Video Gallery", labelBn: "গ্যালারি" },
        { subpath: "/teachers", labelEn: "Faculty & Teachers", labelBn: "শিক্ষকমণ্ডলী" },
      ],
    },
    { key: "contact", subpath: "/contact", labelEn: "Contact", labelBn: "যোগাযোগ" },
  ];

  const isSubpathActive = (subpath: string) => {
    const cleanTarget = effectiveBasePath
      ? `${effectiveBasePath}${subpath}`
      : subpath || "/";
    if (subpath === "") {
      return pathname === cleanTarget || pathname === `${cleanTarget}/` || pathname === `/school/${site.slug}`;
    }
    return pathname === cleanTarget || pathname?.startsWith(`${cleanTarget}/`) || pathname?.endsWith(subpath);
  };

  return (
    <SchoolMotionProvider>
      <SchoolSiteProvider
        slug={site.slug}
        basePath={effectiveBasePath}
        previewToken={previewToken}
      >
        <div
          className="school-site-surface min-h-screen flex flex-col bg-white dark:bg-[#0b1220] text-[var(--site-text,#263445)] dark:text-slate-100 selection:bg-[#D9A441]/30 transition-colors"
          style={
            {
              "--site-navy": themeNavy,
              "--site-royal": themeRoyal,
              "--site-gold": themeGold,
              "--site-ivory": themeIvory,
              "--site-emerald": themeEmerald,
              "--site-crimson": themeCrimson,
              "--site-soft-blue": themeSoftBlue,
              "--site-text": themeText,
              "--site-muted": themeMuted,
              "--site-border": themeBorder,
              fontFamily: isBn
                ? "'Hind Siliguri', 'Noto Sans Bengali', system-ui, sans-serif"
                : "'Plus Jakarta Sans', 'Inter', 'Manrope', system-ui, sans-serif",
            } as React.CSSProperties
          }
        >
          {/* Draft Preview Security Banner */}
          {site.is_preview && (
            <div className="bg-amber-400 text-[#173B67] px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-center gap-3 z-50 border-b border-amber-500/40">
              <span className="inline-flex items-center gap-1.5">
                <Eye size={14} />
                <span>
                  {isBn
                    ? "খসড়া প্রিভিউ মোড — এই সংস্করণটি এখনো পাবলিক ওয়েবসাইটে প্রকাশিত হয়নি"
                    : "AUTHORIZED DRAFT PREVIEW — Viewing unpublished CMS changes"}
                </span>
              </span>
              <Link
                href="/dashboard/website"
                className="px-2.5 py-0.5 rounded bg-[#173B67] text-white text-[11px] hover:bg-[#285C91]"
              >
                {isBn ? "CMS-এ ফিরুন" : "Back to Website CMS"}
              </Link>
            </div>
          )}

          {/* Layer 1: Top Institutional Utility Bar (Deep Navy) */}
          <div className="bg-[var(--site-navy,#173B67)] text-white/90 text-xs border-b border-white/10">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                {brand.primary_phone && (
                  <a
                    href={`tel:${brand.primary_phone}`}
                    onClick={() =>
                      trackSchoolConversion("phone_click", { phone: brand.primary_phone }, analyticsEnabled)
                    }
                    className="inline-flex items-center gap-1.5 hover:text-[#D9A441] transition-colors"
                  >
                    <Phone size={13} className="text-[#D9A441]" />
                    <span>
                      {isBn ? "অফিস:" : "Office:"} {brand.primary_phone}
                    </span>
                  </a>
                )}
                {brand.email && (
                  <a
                    href={`mailto:${brand.email}`}
                    className="hidden sm:inline-flex items-center gap-1.5 hover:text-[#D9A441] transition-colors"
                  >
                    <Mail size={13} className="text-[#D9A441]" />
                    <span>{brand.email}</span>
                  </a>
                )}
                {(brand.address || brand.address_bn || site.slug === "kidsshine") && (
                  <a
                    href={mapLinkHref || undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open school location in Google Maps"
                    className="inline-flex max-w-[48vw] sm:max-w-none items-center gap-1.5 text-[#FAF9F5]/75 hover:text-[#D9A441] transition-colors"
                  >
                    <MapPin size={13} className="text-[#D9A441]" />
                    <span className="truncate">{site.slug === "kidsshine" ? "Nazrul Avenue, Kandirpar, Cumilla, Bangladesh" : (isBn && brand.address_bn ? brand.address_bn : brand.address)}</span>
                  </a>
                )}
              </div>

              <div className="flex items-center gap-2.5 ml-auto">
                {brand.academic_session && (
                  <span className="hidden md:inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#D9A441]/15 text-[#F3CF7A] border border-[#D9A441]/30 font-medium">
                    {isBn ? `শিক্ষাবর্ষ ${brand.academic_session}` : `Session ${brand.academic_session}`}
                  </span>
                )}
                <Link
                  href={href("/parent-portal")}
                  className="hidden sm:inline-flex items-center gap-1 text-[#FAF9F5]/85 hover:text-[#D9A441] font-medium transition-colors"
                >
                  <span>{isBn ? "অভিভাবক পোর্টাল" : "Parent Portal"}</span>
                </Link>
                <ThemeToggle />
                <button
                  type="button"
                  onClick={toggleLanguage}
                  aria-label={isBn ? "Switch to English" : "বাংলা ভাষায় পরিবর্তন করুন"}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-white/20 hover:border-[#D9A441] text-[#FAF9F5] font-semibold transition-colors"
                >
                  <Globe size={13} className="text-[#D9A441]" />
                  <span>{isBn ? "English" : "বাংলা"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Layer 2: Sticky White Institutional Header */}
          <header
            className={`sticky top-0 z-40 border-b border-[var(--site-border,#E5E9EF)] bg-white/95 backdrop-blur-md transition-shadow duration-200 ${
              isScrolled ? "shadow-sm" : ""
            }`}
          >
            <div
              className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 transition-all duration-200 ${
                isScrolled ? "h-16" : "h-20"
              }`}
            >
              {/* Crest & School Name */}
              <Link
                href={href("")}
                className="flex items-center gap-3 min-w-0 shrink-0 max-w-[260px] sm:max-w-xs group"
              >
                <div
                  className={`rounded-full border-2 border-[var(--site-gold,#D9A441)] bg-[var(--site-navy,#173B67)] text-white flex items-center justify-center shrink-0 overflow-hidden shadow-xs transition-all duration-200 ${
                    isScrolled ? "w-10 h-10" : "w-12 h-12"
                  }`}
                >
                  {logoSrc && !logoFailed ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoSrc}
                      alt={schoolName}
                      className="w-full h-full object-cover"
                      onError={() => setLogoFailed(true)}
                    />
                  ) : (
                    <span className="font-bold text-sm tracking-wider text-[#F6D78F]">{shortCode}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-sm sm:text-base text-[var(--site-navy,#173B67)] leading-tight line-clamp-2 group-hover:text-[var(--site-royal,#285C91)] transition-colors">
                    {schoolName}
                  </div>
                  {!isScrolled && (
                    <div className="text-[11px] text-[var(--site-muted,#64748B)] truncate mt-0.5">
                      {isBn
                        ? brand.admission_classes_bn || brand.tagline_bn || brand.address_bn || ""
                        : brand.admission_classes || brand.tagline || brand.address || ""}
                    </div>
                  )}
                </div>
              </Link>

              {/* Desktop Dropdown Navigation */}
              <nav aria-label="Primary Navigation" className="hidden xl:flex items-center gap-1">
                {navGroups.map((group) => {
                  const hasChildren = Boolean(group.children && group.children.length > 0);
                  const active = hasChildren
                    ? group.children!.some((c) => isSubpathActive(c.subpath))
                    : isSubpathActive(group.subpath || "");

                  if (!hasChildren) {
                    return (
                      <Link
                        key={group.key}
                        href={href(group.subpath || "")}
                        className={`px-3 py-2 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors ${
                          active
                            ? "bg-[var(--site-navy,#173B67)] text-white"
                            : "text-[var(--site-text,#263445)] hover:text-[var(--site-navy,#173B67)] hover:bg-[var(--site-soft-blue,#EEF4F9)]"
                        }`}
                      >
                        {isBn ? group.labelBn : group.labelEn}
                      </Link>
                    );
                  }

                  const isOpen = openDropdown === group.key;
                  return (
                    <div
                      key={group.key}
                      className="relative"
                      onMouseEnter={() => setOpenDropdown(group.key)}
                      onMouseLeave={() => setOpenDropdown(null)}
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenDropdown(isOpen ? null : group.key)}
                        className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors ${
                          active
                            ? "bg-[var(--site-navy,#173B67)] text-white"
                            : "text-[var(--site-text,#263445)] hover:text-[var(--site-navy,#173B67)] hover:bg-[var(--site-soft-blue,#EEF4F9)]"
                        }`}
                      >
                        <span>{isBn ? group.labelBn : group.labelEn}</span>
                        <ChevronDown
                          size={13}
                          className={`transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
                        />
                      </button>

                      {isOpen && (
                        <div className="absolute left-0 top-full pt-1.5 w-60 z-50">
                          <div className="rounded-xl bg-white border border-[var(--site-border,#E5E9EF)] shadow-lg py-2">
                            {group.children!.map((child) => {
                              const childActive = isSubpathActive(child.subpath);
                              return (
                                <Link
                                  key={child.subpath}
                                  href={href(child.subpath)}
                                  onClick={() => setOpenDropdown(null)}
                                  className={`block px-4 py-2 text-xs font-semibold transition-colors ${
                                    childActive
                                      ? "bg-[var(--site-soft-blue,#EEF4F9)] text-[var(--site-royal,#285C91)]"
                                      : "text-[var(--site-text,#263445)] hover:bg-[var(--site-ivory,#FAF9F5)] hover:text-[var(--site-navy,#173B67)]"
                                  }`}
                                >
                                  {isBn ? child.labelBn : child.labelEn}
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </nav>

              {/* Primary Header Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href={href("/parent-portal")}
                  onClick={() =>
                    trackSchoolConversion("portal_login_click", { surface: "header" }, analyticsEnabled)
                  }
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--site-border,#E5E9EF)] text-[var(--site-navy,#173B67)] hover:bg-[var(--site-soft-blue,#EEF4F9)] text-xs font-semibold transition-colors"
                >
                  <GraduationCap size={15} className="text-[var(--site-royal,#285C91)]" />
                  <span>{isBn ? "অভিভাবক পোর্টাল" : "Parent Portal"}</span>
                </Link>
                <Link
                  href={href("/admissions")}
                  className="hidden md:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--site-emerald,#477C68)] hover:opacity-90 text-white text-xs font-semibold shadow-xs transition-opacity"
                >
                  <span>{isBn ? "ভর্তি আবেদন" : "Admissions"}</span>
                  <ArrowRight size={14} />
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  aria-label="Toggle Menu"
                  aria-expanded={mobileMenuOpen}
                  className="xl:hidden p-2 rounded-lg border border-[var(--site-border,#E5E9EF)] text-[var(--site-navy,#173B67)] hover:bg-[var(--site-soft-blue,#EEF4F9)]"
                >
                  {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
                </button>
              </div>
            </div>

            {/* Responsive Mobile / Tablet Navigation Drawer */}
            {mobileMenuOpen && (
              <div className="xl:hidden border-t border-[var(--site-border,#E5E9EF)] bg-white px-4 py-4 space-y-2 shadow-lg max-h-[80vh] overflow-y-auto">
                {navGroups.map((group) => {
                  const hasChildren = Boolean(group.children && group.children.length > 0);
                  if (!hasChildren) {
                    return (
                      <Link
                        key={group.key}
                        href={href(group.subpath || "")}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`block px-3.5 py-2.5 rounded-lg text-sm font-semibold ${
                          isSubpathActive(group.subpath || "")
                            ? "bg-[var(--site-navy,#173B67)] text-white"
                            : "text-[var(--site-text,#263445)] hover:bg-[var(--site-soft-blue,#EEF4F9)]"
                        }`}
                      >
                        {isBn ? group.labelBn : group.labelEn}
                      </Link>
                    );
                  }
                  const expanded = Boolean(mobileExpanded[group.key]);
                  return (
                    <div key={group.key} className="rounded-lg border border-[var(--site-border,#E5E9EF)] overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          setMobileExpanded((prev) => ({ ...prev, [group.key]: !prev[group.key] }))
                        }
                        className="w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-semibold text-[var(--site-navy,#173B67)] bg-[var(--site-ivory,#FAF9F5)]"
                      >
                        <span>{isBn ? group.labelBn : group.labelEn}</span>
                        <ChevronDown
                          size={15}
                          className={`transition-transform ${expanded ? "rotate-180" : ""}`}
                        />
                      </button>
                      {expanded && (
                        <div className="p-1.5 space-y-0.5 bg-white">
                          {group.children!.map((child) => (
                            <Link
                              key={child.subpath}
                              href={href(child.subpath)}
                              onClick={() => setMobileMenuOpen(false)}
                              className={`block px-3 py-2 rounded-md text-xs font-semibold ${
                                isSubpathActive(child.subpath)
                                  ? "bg-[var(--site-navy,#173B67)] text-white"
                                  : "text-[var(--site-text,#263445)] hover:bg-[var(--site-soft-blue,#EEF4F9)]"
                              }`}
                            >
                              {isBn ? child.labelBn : child.labelEn}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                <div className="pt-3 border-t border-[var(--site-border,#E5E9EF)] flex flex-wrap gap-2">
                  <Link
                    href={href("/parent-portal")}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 text-center px-3 py-2.5 rounded-lg border border-[var(--site-border,#E5E9EF)] text-xs font-semibold text-[var(--site-navy,#173B67)]"
                  >
                    {isBn ? "অভিভাবক পোর্টাল" : "Parent Portal"}
                  </Link>
                  <Link
                    href={href("/admissions")}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 text-center px-3 py-2.5 rounded-lg bg-[var(--site-gold,#D9A441)] text-[var(--site-navy,#173B67)] text-xs font-bold"
                  >
                    {isBn ? "ভর্তি আবেদন" : "Admissions"}
                  </Link>
                  {whatsappHref && (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full text-center px-3 py-2.5 rounded-lg bg-[var(--site-emerald,#477C68)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle size={14} />
                      <span>{isBn ? "হোয়াটসঅ্যাপ ভর্তি হেল্প" : "WhatsApp Admissions"}</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </header>

          {/* Official Session Admission Poster Modal (auto-expires March 31, 2027; max once/session) */}
          <AdmissionPosterModal
            posterUrl={(brand as unknown as Record<string, string | null | undefined>).admission_poster_url}
            schoolName={schoolName}
            applyHref={href("/admissions/apply")}
            isBn={isBn}
          />

          {/* Main Content */}
          <main className="flex-1">{children}</main>

          {/* Multi-Column Institutional Footer (Deep Navy) */}
          <footer className="bg-[var(--site-navy,#173B67)] text-[#FAF9F5] border-t-4 border-[var(--site-gold,#D9A441)]">
            {/* Prominent Footer Admission CTA Strip */}
            <div className="border-b border-white/10 bg-black/15">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#D9A441]">
                    {isBn
                      ? brand.academic_session
                        ? `ভর্তি কার্যক্রম ${brand.academic_session}`
                        : "ভর্তি ও ক্যাম্পাস পরিদর্শন"
                      : brand.academic_session
                      ? `Admissions Open — Session ${brand.academic_session}`
                      : "Admissions & Campus Visits"}
                  </p>
                  <h2 className="text-lg sm:text-xl font-bold text-white">
                    {isBn
                      ? `${schoolName}-এ আপনার সন্তানের শিক্ষাজীবন শুরু করুন`
                      : `Begin Your Child's Academic Journey at ${schoolName}`}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href={href("/admissions")}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D9A441] hover:opacity-95 text-[#173B67] text-xs font-bold transition-opacity"
                  >
                    <span>{isBn ? "ভর্তি অনুসন্ধান" : "Apply / Inquire"}</span>
                    <ArrowRight size={14} />
                  </Link>
                  <Link
                    href={href("/fee-structure")}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-white/25 hover:bg-white/10 text-white text-xs font-semibold transition-colors"
                  >
                    <span>{isBn ? "ফি কাঠামো" : "Fee Structure"}</span>
                  </Link>
                </div>
              </div>
            </div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10">
              {/* Col 1: Identity & Social */}
              <div className="lg:col-span-4 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full border-2 border-[#D9A441] bg-[#285C91] flex items-center justify-center shrink-0 overflow-hidden">
                    {logoSrc && !logoFailed ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={logoSrc}
                        alt={schoolName}
                        className="w-full h-full object-cover"
                        onError={() => setLogoFailed(true)}
                      />
                    ) : (
                      <span className="font-bold text-xs text-[#F3CF7A]">{shortCode}</span>
                    )}
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-white">{schoolName}</h3>
                    {brand.academic_session && (
                      <p className="text-xs text-[#D9A441]">
                        {isBn
                          ? `শিক্ষাবর্ষ ${brand.academic_session}`
                          : `Academic Session ${brand.academic_session}`}
                      </p>
                    )}
                  </div>
                </div>
                <p className="text-xs text-[#FAF9F5]/75 leading-relaxed">
                  {isBn
                    ? brand.tagline_bn || brand.address_bn || ""
                    : brand.tagline || brand.address || ""}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {facebookHref && (
                    <a
                      href={facebookHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-[#F3CF7A]"
                    >
                      <span>Facebook</span>
                      <ExternalLink size={11} />
                    </a>
                  )}
                  {youtubeHref && (
                    <a
                      href={youtubeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-[#F3CF7A]"
                    >
                      <span>YouTube</span>
                      <ExternalLink size={11} />
                    </a>
                  )}
                </div>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[11px] text-[#FAF9F5]/80">
                  <ShieldCheck size={14} className="text-[#D9A441]" />
                  <span>
                    {isBn ? "পরিচালিত প্ল্যাটফর্ম:" : "Powered by"}{" "}
                    <strong className="text-white">{brand.technology_partner || "Education OS"}</strong>
                  </span>
                </div>
              </div>

              {/* Col 2: Academics */}
              <div className="lg:col-span-2 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#D9A441]">
                  {isBn ? "একাডেমিক" : "Academics"}
                </h3>
                <ul className="space-y-2 text-xs text-[#FAF9F5]/80">
                  <li><Link href={href("/programs")} className="hover:text-[#D9A441]">{isBn ? "পাঠ্যক্রম ও প্রোগ্রাম" : "Academic Programs"}</Link></li>
                  <li><Link href={href("/class-routine")} className="hover:text-[#D9A441]">{isBn ? "ক্লাস রুটিন" : "Class Routine"}</Link></li>
                  <li><Link href={href("/exam-schedule")} className="hover:text-[#D9A441]">{isBn ? "পরীক্ষার সময়সূচি" : "Examination Schedule"}</Link></li>
                  <li><Link href={href("/marks-distribution")} className="hover:text-[#D9A441]">{isBn ? "নম্বর বণ্টন" : "Marks Distribution"}</Link></li>
                  <li><Link href={href("/fee-structure")} className="hover:text-[#D9A441]">{isBn ? "ফি কাঠামো" : "Fee Structure"}</Link></li>
                </ul>
              </div>

              {/* Col 3: Quick Navigation */}
              <div className="lg:col-span-3 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#D9A441]">
                  {isBn ? "গুরুত্বপূর্ণ নেভিগেশন" : "Quick Navigation"}
                </h3>
                <ul className="space-y-2 text-xs text-[#FAF9F5]/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-x-4">
                  <li><Link href={href("/mission-vision")} className="hover:text-[#D9A441]">{isBn ? "লক্ষ্য ও রূপকল্প" : "Mission & Vision"}</Link></li>
                  <li><Link href={href("/principal-message")} className="hover:text-[#D9A441]">{isBn ? "অধ্যক্ষের বার্তা" : "Principal's Message"}</Link></li>
                  <li><Link href={href("/administration")} className="hover:text-[#D9A441]">{isBn ? "প্রশাসন ও নেতৃত্ব" : "Administration"}</Link></li>
                  <li><Link href={href("/events")} className="hover:text-[#D9A441]">{isBn ? "অনুষ্ঠান ও ক্যালেন্ডার" : "Events"}</Link></li>
                  <li><Link href={href("/notices")} className="hover:text-[#D9A441]">{isBn ? "নোটিশ বোর্ড" : "Notice Board"}</Link></li>
                  <li><Link href={href("/gallery")} className="hover:text-[#D9A441]">{isBn ? "ক্যাম্পাস গ্যালারি" : "Gallery"}</Link></li>
                  <li><Link href={href("/teachers")} className="hover:text-[#D9A441]">{isBn ? "শিক্ষকবৃন্দ" : "Teachers"}</Link></li>
                  <li><Link href={href("/parent-portal")} className="hover:text-[#D9A441]">{isBn ? "অভিভাবক পোর্টাল" : "Parent Portal"}</Link></li>
                </ul>
              </div>

              {/* Col 4: Contact & Location Map */}
              <div className="lg:col-span-3 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#D9A441]">
                  {isBn ? "যোগাযোগ ও অবস্থান" : "Contact & Location"}
                </h3>
                <div className="space-y-2.5 text-xs text-[#FAF9F5]/85 leading-relaxed">
                  {(brand.address || brand.address_bn) && (
                    <p className="flex items-start gap-2">
                      <MapPin size={14} className="text-[#D9A441] shrink-0 mt-0.5" />
                      <span>{isBn && brand.address_bn ? brand.address_bn : brand.address}</span>
                    </p>
                  )}
                  {(brand.office_hours || brand.office_hours_bn) && (
                    <p className="flex items-start gap-2 text-[#FAF9F5]/75">
                      <Clock size={14} className="text-[#D9A441] shrink-0 mt-0.5" />
                      <span>{isBn && brand.office_hours_bn ? brand.office_hours_bn : brand.office_hours}</span>
                    </p>
                  )}
                  {brand.primary_phone && (
                    <p className="flex items-center gap-2">
                      <Phone size={14} className="text-[#D9A441] shrink-0" />
                      <a href={`tel:${brand.primary_phone}`} className="hover:text-[#D9A441]">
                        {brand.primary_phone}
                      </a>
                    </p>
                  )}
                  {brand.whatsapp_phone && (
                    <p className="flex items-center gap-2">
                      <MessageCircle size={14} className="text-[#34D399] shrink-0" />
                      <span>{isBn ? "হোয়াটসঅ্যাপ:" : "WhatsApp:"} {brand.whatsapp_phone}</span>
                    </p>
                  )}
                  {brand.email && (
                    <p className="flex items-center gap-2">
                      <Mail size={14} className="text-[#D9A441] shrink-0" />
                      <a href={`mailto:${brand.email}`} className="hover:text-[#D9A441]">
                        {brand.email}
                      </a>
                    </p>
                  )}
                  {mapEmbedHref ? (
                    <div className="pt-2">
                      <iframe
                        title={`${schoolName} Campus Map`}
                        src={mapEmbedHref}
                        loading="lazy"
                        className="w-full h-28 rounded-xl border border-white/15"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    </div>
                  ) : mapLinkHref ? (
                    <p className="pt-1">
                      <a
                        href={mapLinkHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-[#F3CF7A]"
                      >
                        <MapPin size={12} />
                        <span>{isBn ? "মানচিত্রে ক্যাম্পাস দেখুন" : "View Campus Location"}</span>
                      </a>
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="border-t border-white/10 bg-black/15">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#EEF4F9]/75">
                <span>
                  © {new Date().getFullYear()} {schoolName}.{" "}
                  {isBn ? "সর্বস্বত্ব সংরক্ষিত।" : "All rights reserved."}
                </span>
                <div className="flex items-center gap-4">
                  <Link href={href("/privacy")} className="hover:text-white">
                    {isBn ? "গোপনীয়তা নীতি" : "Privacy"}
                  </Link>
                  <Link href={href("/terms")} className="hover:text-white">
                    {isBn ? "শর্তাবলি" : "Terms"}
                  </Link>
                  <Link href="/" className="hover:text-white">
                    {isBn ? "Powered by Education OS" : "Powered by Education OS"}
                  </Link>
                </div>
              </div>
            </div>
          </footer>

          {/* Persistent WhatsApp Quick Inquiry Button */}
          {whatsappHref && (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackSchoolConversion("whatsapp_click", { surface: "floating_cta" }, analyticsEnabled)
              }
              aria-label="WhatsApp Admission Inquiry"
              className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[var(--site-emerald,#477C68)] hover:opacity-95 text-white text-xs font-semibold shadow-lg border border-white/25 transition-transform hover:scale-[1.02]"
            >
              <MessageCircle size={16} />
              <span className="hidden sm:inline">
                {isBn ? "হোয়াটসঅ্যাপে ভর্তি তথ্য" : "WhatsApp Inquiry"}
              </span>
            </a>
          )}
        </div>
      </SchoolSiteProvider>
    </SchoolMotionProvider>
  );
}
