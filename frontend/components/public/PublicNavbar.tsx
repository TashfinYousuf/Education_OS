"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, ChevronDown, Sun, Moon, Languages, ArrowUpRight } from "lucide-react";
import { useTheme } from "next-themes";
import { useLanguage } from "@/components/providers";

export default function PublicNavbar() {
  const [isOpen, setIsOpen] = useState(false);
  const [solutionsOpen, setSolutionsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const { language, toggleLanguage, t } = useLanguage();
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    setMounted(true);
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setIsOpen(false);
    setSolutionsOpen(false);
  }, [pathname]);

  const navClass = (href: string) =>
    `rounded-full px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${pathname === href ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`;

  return (
    <header className={`fixed inset-x-0 top-0 z-50 border-b transition-all duration-300 ${scrolled ? "border-border/80 bg-background/90 shadow-sm backdrop-blur-xl" : "border-transparent bg-background/75 backdrop-blur-md"}`}>
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="group flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="EducationOS home">
          <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-primary text-primary-foreground shadow-lg shadow-primary/20">
            <span className="text-xl font-black tracking-[-0.08em]">E<span className="text-primary-foreground/70">O</span></span>
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-[19px] font-extrabold tracking-[-0.045em] text-foreground">Education<span className="text-primary">OS</span></span>
            <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Institutional platform</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
          <div className="relative">
            <button type="button" onClick={() => setSolutionsOpen(v => !v)} aria-expanded={solutionsOpen} className={`${navClass("/solutions")} inline-flex items-center gap-1`}>
              {t("nav.solutions")} <ChevronDown size={14} className={solutionsOpen ? "rotate-180 transition-transform" : "transition-transform"} />
            </button>
            {solutionsOpen && <div className="absolute left-0 top-full mt-3 w-72 rounded-2xl border border-border bg-popover p-2 shadow-2xl">
              {[["/solutions/schools","nav.schools"],["/solutions/colleges","nav.colleges"],["/solutions/academies","nav.academies"]].map(([href,key]) => <Link key={href} href={href} className="block rounded-xl px-4 py-3 text-sm font-medium text-popover-foreground hover:bg-accent">{t(key)}</Link>)}
            </div>}
          </div>
          <Link href="/features" className={navClass("/features")}>{t("nav.features")}</Link>
          <Link href="/pricing" className={navClass("/pricing")}>{t("nav.pricing")}</Link>
          <Link href="/technology" className={navClass("/technology")}>{t("nav.technology")}</Link>
          <Link href="/security" className={navClass("/security")}>{t("nav.security")}</Link>
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <button type="button" onClick={toggleLanguage} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold text-foreground hover:bg-accent" aria-label="Switch language">
            <Languages size={15}/>{language === "EN" ? "বাংলা" : "English"}
          </button>
          <button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border text-foreground hover:bg-accent" aria-label="Toggle color theme">
            {mounted && theme === "dark" ? <Sun size={16}/> : <Moon size={16}/>}
          </button>
          <Link href="/login" className="rounded-full px-3.5 py-2 text-sm font-semibold text-foreground hover:bg-accent">{t("nav.login")}</Link>
          <Link href="/contact" className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/20 transition hover:-translate-y-0.5 hover:shadow-lg">{t("nav.getStarted")}<ArrowUpRight size={15}/></Link>
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <button type="button" onClick={toggleLanguage} className="rounded-full border border-border px-3 py-2 text-xs font-bold text-foreground" aria-label="Switch language">{language === "EN" ? "বাং" : "EN"}</button>
          <button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-foreground" aria-label="Toggle color theme">{mounted && theme === "dark" ? <Sun size={16}/> : <Moon size={16}/>}</button>
          <button type="button" onClick={() => setIsOpen(v => !v)} className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-foreground" aria-label={isOpen ? "Close menu" : "Open menu"}>{isOpen ? <X size={19}/> : <Menu size={19}/>}</button>
        </div>
      </div>
      {isOpen && <div className="border-t border-border bg-background/95 px-4 pb-5 pt-3 shadow-xl backdrop-blur-xl lg:hidden">
        <nav className="mx-auto flex max-w-7xl flex-col gap-1" aria-label="Mobile navigation">
          {[["/solutions","nav.solutions"],["/features","nav.features"],["/pricing","nav.pricing"],["/technology","nav.technology"],["/security","nav.security"],["/login","nav.login"]].map(([href,key]) => <Link key={href} href={href} className="rounded-xl px-4 py-3 text-sm font-semibold text-foreground hover:bg-accent">{t(key)}</Link>)}
          <Link href="/contact" className="mt-2 rounded-xl bg-primary px-4 py-3 text-center text-sm font-bold text-primary-foreground">{t("nav.getStarted")}</Link>
        </nav>
      </div>}
    </header>
  );
}
