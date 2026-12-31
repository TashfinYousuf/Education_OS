"use client";

import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, BrainCircuit, ShieldCheck, GraduationCap, Factory, Landmark, BookOpen, Workflow, Layers3, Compass, Sparkles, Microscope, Network, Sun, Moon, Globe2 } from "lucide-react";

type Lang = "en" | "bn";
const copy = {
  en: {
    nav: ["Vision", "Research", "Portfolio", "Principles", "Contact"],
    eyebrow: "INDEPENDENT RESEARCH & TECHNOLOGY",
    h1: "Engineering intelligence.", h2: "Empowering humanity.",
    intro: "Humane Revolution Technologies is an independent research and technology initiative building intelligent systems, secure digital infrastructure and transformative products for a more capable human future.",
    explore: "Explore our work", visionLabel: "OUR VISION", visionTitle: "A future expanded by human potential.",
    vision: "To engineer a future where intelligence, technology, and innovation empower humanity, expand human potential, and solve the world's contemporary complex challenges.",
    missionLabel: "OUR MISSION", mission: "To research, develop, and deploy transformative technologies across artificial intelligence, cybersecurity, intelligent systems, and emerging scientific domains — creating meaningful impact through responsible innovation.",
    philosophyLabel: "OUR PHILOSOPHY", philosophy: "Technology should not replace humanity's potential. It should expand it.",
    mottoLabel: "OUR MOTTO", motto: "Revolutionizing Technology. Empowering Humanity.",
    researchTitle: "Where disciplines converge.", research: "Research-led exploration connecting frontier ideas with practical systems and responsible deployment.",
    portfolioTitle: "Ideas, engineered into systems.", portfolio: "A curated view of our technology directions. Public descriptions focus on purpose and impact—not proprietary implementation.",
    principlesTitle: "Progress with purpose.", contactTitle: "Build what moves humanity forward.", contact: "For research collaboration, institutional partnerships and meaningful technology challenges.",
  },
  bn: {
    nav: ["দর্শন", "গবেষণা", "প্রকল্প", "নীতি", "যোগাযোগ"],
    eyebrow: "স্বাধীন গবেষণা ও প্রযুক্তি উদ্যোগ",
    h1: "প্রকৌশলে বুদ্ধিমত্তা।", h2: "মানবতার ক্ষমতায়ন।",
    intro: "হিউম্যান রেভল্যুশন টেকনোলজিস একটি স্বাধীন গবেষণা ও প্রযুক্তি উদ্যোগ, যা মানবিক সম্ভাবনাকে প্রসারিত করতে বুদ্ধিমান সিস্টেম, নিরাপদ ডিজিটাল অবকাঠামো ও রূপান্তরমূলক প্রযুক্তিপণ্য নির্মাণ করছে।",
    explore: "আমাদের কাজ দেখুন", visionLabel: "আমাদের ভিশন", visionTitle: "মানবিক সম্ভাবনায় প্রসারিত ভবিষ্যৎ।",
    vision: "এমন এক ভবিষ্যৎ নির্মাণ করা, যেখানে বুদ্ধিমত্তা, প্রযুক্তি ও উদ্ভাবন মানবতার ক্ষমতায়ন করবে, মানুষের সম্ভাবনা প্রসারিত করবে এবং সমসাময়িক বিশ্বের জটিল চ্যালেঞ্জ মোকাবিলা করবে।",
    missionLabel: "আমাদের মিশন", mission: "কৃত্রিম বুদ্ধিমত্তা, সাইবার নিরাপত্তা, বুদ্ধিমান সিস্টেম ও উদীয়মান বৈজ্ঞানিক ক্ষেত্রে রূপান্তরমূলক প্রযুক্তি গবেষণা, উন্নয়ন ও বাস্তবায়নের মাধ্যমে দায়িত্বশীল উদ্ভাবনে অর্থবহ প্রভাব সৃষ্টি করা।",
    philosophyLabel: "আমাদের দর্শন", philosophy: "প্রযুক্তি মানবিক সম্ভাবনাকে প্রতিস্থাপন করবে না। বরং সেটিকে প্রসারিত করবে।",
    mottoLabel: "আমাদের মূলমন্ত্র", motto: "প্রযুক্তিতে বিপ্লব। মানবতার ক্ষমতায়ন।",
    researchTitle: "বিভিন্ন জ্ঞানের সংযোগস্থলে।", research: "অগ্রবর্তী ধারণাকে বাস্তব সিস্টেম ও দায়িত্বশীল বাস্তবায়নের সঙ্গে যুক্ত করা গবেষণানির্ভর উদ্যোগ।",
    portfolioTitle: "ধারণা থেকে কার্যকর সিস্টেম।", portfolio: "আমাদের প্রযুক্তিগত দিকনির্দেশনার নির্বাচিত পরিচিতি। প্রকাশ্য বিবরণে উদ্দেশ্য ও প্রভাব তুলে ধরা হয়—মালিকানাধীন বাস্তবায়ন নয়।",
    principlesTitle: "উদ্দেশ্যনির্ভর অগ্রগতি।", contactTitle: "মানবতার অগ্রগতিতে অবদান রাখুন।", contact: "গবেষণা সহযোগিতা, প্রাতিষ্ঠানিক অংশীদারত্ব ও অর্থবহ প্রযুক্তিগত চ্যালেঞ্জ নিয়ে যোগাযোগ করুন।",
  },
};

const projects = [
  [GraduationCap, "EducationOS", "Education & Institutional Systems", "An institutional platform connecting academic operations, admissions, finance and AI-assisted learning."],
  [ShieldCheck, "AEGIS-X SENTINEL", "Cybersecurity & Digital Defense", "An AI-assisted cyber defence and governance direction focused on visibility, risk and accountable response."],
  [Network, "Omni-Brain AIOS", "Agentic Intelligence", "A multi-model AI environment exploring orchestration, tools, knowledge and coordinated workflows."],
  [BookOpen, "GSTU IR AI", "Academic Intelligence", "An academic research assistant direction combining institutional knowledge retrieval and source-grounded learning."],
  [BrainCircuit, "Ruhi AI", "Human-Centered Intelligence", "A human-centred AI concept exploring cognitive interaction and ethical design."],
  [Factory, "Business & Industrial Systems", "Enterprise Intelligence", "Research and product directions for business operations, industry workflows and decision support."],
  [Workflow, "Aegis Finance AI", "Financial Intelligence", "A financial intelligence direction centred on data integrity, reconciliation and risk awareness."],
  [Landmark, "Civic & Knowledge AI", "Governance & Verified Knowledge", "Evidence-oriented knowledge systems exploring provenance and trustworthy AI."],
  [Sparkles, "Professional Digital Twin", "Role-Based Agentic Systems", "A role-aware work assistant concept with permission boundaries and human approval."],
] as const;

export default function HrtLabsPage() {
  const [lang, setLang] = useState<Lang>("en");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [translateReady, setTranslateReady] = useState(false);
  const t = copy[lang];

  useEffect(() => {
    const savedTheme = localStorage.getItem("hrt-theme");
    const savedLang = localStorage.getItem("hrt-language");
    if (savedTheme === "light" || savedTheme === "dark") setTheme(savedTheme);
    if (savedLang === "en" || savedLang === "bn") setLang(savedLang);
    (window as Window & { googleTranslateElementInit?: () => void }).googleTranslateElementInit = () => {
      const google = (window as Window & { google?: { translate?: { TranslateElement?: new (options: object, id: string) => unknown } } }).google;
      if (google?.translate?.TranslateElement) {
        new google.translate.TranslateElement({ pageLanguage: "en", includedLanguages: "ar,de,es,fr,hi,ja,ko,pt,ru,zh-CN", autoDisplay: false }, "hrt-translate");
        setTranslateReady(true);
      }
    };
    if (!document.getElementById("hrt-google-translate-script")) {
      const script = document.createElement("script");
      script.id = "hrt-google-translate-script";
      script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.hrtTheme = theme;
    document.documentElement.lang = lang;
    localStorage.setItem("hrt-theme", theme);
    localStorage.setItem("hrt-language", lang);
  }, [theme, lang]);

  const anchors = ["vision", "research", "portfolio", "principles", "contact"];
  return (
    <main className={theme === "dark" ? "min-h-screen overflow-hidden bg-[#080c14] text-[#f4f7fb]" : "min-h-screen overflow-hidden bg-[#f5f7fa] text-[#111827]"}>
      <style jsx global>{`
        html[data-hrt-theme="dark"]{--hrt-surface:#111925;--hrt-muted:#a7b2c0;--hrt-line:rgba(255,255,255,.09)}
        html[data-hrt-theme="light"]{--hrt-surface:#fff;--hrt-muted:#526071;--hrt-line:rgba(17,24,39,.11)}
        .hrt-muted{color:var(--hrt-muted)}.hrt-card{border:1px solid var(--hrt-line);background:var(--hrt-surface);transition:transform .25s,border-color .25s,box-shadow .25s}
        .hrt-card:hover{transform:translateY(-4px);border-color:rgba(91,219,226,.42);box-shadow:0 22px 60px rgba(0,0,0,.12)}
        .hrt-glow{background:radial-gradient(ellipse at 18% 20%,rgba(74,222,228,.13),transparent 42%),radial-gradient(ellipse at 85% 45%,rgba(139,119,255,.14),transparent 40%)}
        .hrt-translate .goog-te-gadget{font-size:0!important}.hrt-translate select{background:var(--hrt-surface);color:inherit;border:1px solid var(--hrt-line);border-radius:999px;padding:7px 10px;font-size:11px;max-width:115px}.goog-te-banner-frame{display:none!important}body{top:0!important}
        @media(prefers-reduced-motion:reduce){.hrt-card{transition:none!important}}
      `}</style>
      <div className="hrt-glow pointer-events-none fixed inset-0"/>
      <header className="relative z-20 border-b border-white/10 backdrop-blur-xl"><div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <a href="#top" className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl border border-cyan-300/35 bg-cyan-200/[0.06] font-mono text-xs font-bold tracking-[-.12em] text-cyan-200">HRT</span><span><b className="block text-sm tracking-[.19em]">HRT LABS</b><small className="block text-[8px] tracking-[.17em] opacity-55">HUMANE REVOLUTION TECHNOLOGIES</small></span></a>
        <nav className="hidden items-center gap-7 lg:flex">{anchors.map((a,i)=><a key={a} href={`#${a}`} className="text-xs opacity-65 transition hover:text-cyan-300 hover:opacity-100">{t.nav[i]}</a>)}</nav>
        <div className="flex items-center gap-2"><div id="hrt-translate" className="hrt-translate hidden sm:block" aria-label="Google Translate"/><button onClick={()=>setLang(lang==="en"?"bn":"en")} className="rounded-full border border-white/15 px-3 py-2 text-[10px] font-semibold">{lang==="en"?"বাংলা":"EN"}</button><button onClick={()=>setTheme(theme==="dark"?"light":"dark")} className="grid h-9 w-9 place-items-center rounded-full border border-white/15" aria-label="Toggle theme">{theme==="dark"?<Sun size={15}/>:<Moon size={15}/>}</button></div>
      </div></header>
      <section id="top" className="relative mx-auto grid min-h-[740px] max-w-7xl items-center gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[1.1fr_.9fr]">
        <div><div className="mb-7 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/[0.06] px-4 py-2 font-mono text-[9px] uppercase tracking-[.2em] text-cyan-200"><span className="h-1.5 w-1.5 rounded-full bg-cyan-200"/>{t.eyebrow}</div><h1 className="max-w-4xl text-[clamp(3.2rem,7vw,6.6rem)] font-semibold leading-[.99] tracking-[-.065em]">{t.h1}<br/><span className="bg-gradient-to-r from-cyan-200 via-blue-300 to-violet-300 bg-clip-text text-transparent">{t.h2}</span></h1><p className="hrt-muted mt-8 max-w-2xl text-base leading-8 sm:text-lg">{t.intro}</p><div className="mt-9 flex flex-wrap gap-3"><a href="#portfolio" className="inline-flex items-center gap-2 rounded-full bg-cyan-100 px-6 py-3 text-xs font-bold text-slate-950">{t.explore}<ArrowRight size={15}/></a><a href="#vision" className="inline-flex items-center gap-2 rounded-full border border-white/15 px-6 py-3 text-xs font-semibold">{t.nav[0]}<ArrowUpRight size={15}/></a></div><div className="mt-12 flex flex-wrap gap-6 border-t border-white/10 pt-5 font-mono text-[9px] uppercase tracking-[.15em] opacity-45"><span>Research-led</span><span>Security-conscious</span><span>Human-centred</span><span>Built for impact</span></div></div>
        <div className="relative mx-auto aspect-square w-full max-w-[430px]"><div className="absolute inset-8 rounded-full bg-cyan-400/10 blur-3xl"/><div className="relative grid h-full place-items-center rounded-[2.4rem] border border-white/10 bg-gradient-to-br from-white/[0.09] via-white/[0.02] to-cyan-300/[0.06] shadow-2xl"><div className="absolute inset-5 rounded-[2rem] border border-dashed border-cyan-100/15"/><div className="absolute inset-[15%] rounded-full border border-cyan-100/20"/><div className="absolute inset-[28%] rounded-full border border-violet-100/25"/><div className="text-center"><div className="text-[clamp(5rem,13vw,8rem)] font-black leading-none tracking-[-.14em] text-transparent [background:linear-gradient(135deg,#fff,#a5f3fc,#a78bfa)] bg-clip-text">HRT</div><div className="mt-4 font-mono text-[9px] uppercase tracking-[.3em] text-cyan-100/60">Humanity · Research · Technology</div></div><span className="absolute bottom-8 left-8 font-mono text-[8px] tracking-[.16em] opacity-40">INTELLIGENCE SYSTEMS</span><span className="absolute bottom-8 right-8 font-mono text-[8px] tracking-[.16em] opacity-40">FUTURE FOCUSED</span></div></div>
      </section>
      <section id="vision" className="border-y border-white/10 bg-white/[0.025]"><div className="mx-auto grid max-w-7xl gap-10 px-5 py-24 sm:px-8 lg:grid-cols-[.7fr_1.3fr]"><div><p className="font-mono text-[10px] tracking-[.2em] text-cyan-300">{t.visionLabel}</p><h2 className="mt-5 text-4xl font-semibold leading-tight tracking-[-.045em] sm:text-5xl">{t.visionTitle}</h2></div><div className="space-y-8"><div><p className="mb-3 font-mono text-[9px] tracking-[.18em] text-violet-300">{t.visionLabel}</p><p className="hrt-muted text-lg leading-9">{t.vision}</p></div><div><p className="mb-3 font-mono text-[9px] tracking-[.18em] text-violet-300">{t.missionLabel}</p><p className="hrt-muted text-lg leading-9">{t.mission}</p></div><blockquote className="border-l-2 border-cyan-200 pl-6 text-xl font-medium leading-8"><small className="mb-2 block font-mono text-[9px] tracking-[.2em] text-cyan-300">{t.philosophyLabel}</small>{t.philosophy}</blockquote><div className="rounded-2xl border border-cyan-200/15 bg-gradient-to-r from-cyan-200/[0.08] to-violet-300/[0.08] p-6"><p className="font-mono text-[9px] tracking-[.2em] text-cyan-200">{t.mottoLabel}</p><p className="mt-3 text-xl font-semibold sm:text-2xl">{t.motto}</p></div></div></div></section>
      <section id="research" className="mx-auto max-w-7xl px-5 py-24 sm:px-8"><div className="mb-12"><p className="font-mono text-[10px] tracking-[.2em] text-cyan-300">RESEARCH & DEVELOPMENT</p><h2 className="mt-4 text-4xl font-semibold tracking-[-.045em] sm:text-5xl">{t.researchTitle}</h2><p className="hrt-muted mt-5 max-w-2xl text-sm leading-7">{t.research}</p></div><div className="grid gap-4 md:grid-cols-3">{[[Microscope,"Frontier Research","Explore difficult questions across AI, intelligent systems, security and human-computer interaction."],[Layers3,"Engineered Products","Translate research into dependable software, platforms and tools with practical utility."],[Compass,"Responsible Impact","Build with privacy, security, transparency and meaningful human agency at the centre."]].map(([Icon,title,desc],i)=>{const I=Icon as typeof Microscope;return <article key={title as string} className="hrt-card rounded-3xl p-7"><div className="flex justify-between"><I className="text-cyan-300" size={24}/><span className="font-mono text-xs opacity-30">0{i+1}</span></div><h3 className="mt-8 text-xl font-semibold">{title as string}</h3><p className="hrt-muted mt-3 text-sm leading-7">{desc as string}</p></article>})}</div></section>
      <section id="portfolio" className="border-y border-white/10 bg-[#0b111c] text-white"><div className="mx-auto max-w-7xl px-5 py-24 sm:px-8"><div className="mb-12"><p className="font-mono text-[10px] tracking-[.2em] text-cyan-300">SELECTED INITIATIVES</p><h2 className="mt-4 text-4xl font-semibold tracking-[-.045em] sm:text-5xl">{t.portfolioTitle}</h2><p className="mt-5 max-w-2xl text-sm leading-7 text-slate-400">{t.portfolio}</p></div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{projects.map(([Icon,name,domain,desc])=>{const I=Icon as typeof GraduationCap;return <article key={name} className="group flex min-h-[240px] flex-col rounded-3xl border border-white/10 bg-white/[0.025] p-6 transition hover:-translate-y-1 hover:border-cyan-200/30 hover:bg-white/[0.05]"><span className="grid h-11 w-11 place-items-center rounded-2xl border border-cyan-200/15 bg-cyan-200/[0.06] text-cyan-100"><I size={20}/></span><p className="mt-6 font-mono text-[8px] uppercase tracking-[.18em] text-cyan-200/70">{domain}</p><h3 className="mt-2 text-lg font-semibold">{name}</h3><p className="mt-3 flex-1 text-xs leading-6 text-slate-400">{desc}</p><span className="mt-5 font-mono text-[8px] uppercase tracking-wider text-slate-500">Curated public overview</span></article>})}</div><p className="mt-6 text-[10px] leading-6 text-slate-500">No public source-code links, private repository details or unreleased implementation differentiators are disclosed here.</p></div></section>
      <section id="principles" className="mx-auto max-w-7xl px-5 py-24 sm:px-8"><div className="grid gap-12 lg:grid-cols-[.8fr_1.2fr]"><div><p className="font-mono text-[10px] tracking-[.2em] text-cyan-300">OUR PRINCIPLES</p><h2 className="mt-4 text-4xl font-semibold tracking-[-.045em] sm:text-5xl">{t.principlesTitle}</h2><p className="hrt-muted mt-6 max-w-lg text-sm leading-7">Ambition is meaningful when matched by engineering discipline, accountability and measurable human value.</p></div><div className="grid gap-3 sm:grid-cols-2">{[["Human agency","People remain informed, empowered and in control."],["Security by design","Privacy, threat modelling and resilience are engineering fundamentals."],["Evidence over claims","Capabilities, maturity and outcomes are described honestly."],["Responsible innovation","Technology is developed with care for its social consequences."]].map(([a,b],i)=><article key={a} className="hrt-card rounded-2xl p-6"><span className="font-mono text-[9px] text-cyan-300">PRINCIPLE / 0{i+1}</span><h3 className="mt-4 font-semibold">{a}</h3><p className="hrt-muted mt-2 text-xs leading-6">{b}</p></article>)}</div></div></section>
      <section id="contact" className="px-5 pb-24 sm:px-8"><div className="mx-auto max-w-7xl rounded-[2rem] border border-cyan-100/15 bg-gradient-to-br from-cyan-300/[0.12] via-blue-500/[0.07] to-violet-500/[0.12] px-7 py-14 text-center sm:px-14"><Globe2 className="mx-auto text-cyan-100" size={28}/><p className="mt-5 font-mono text-[9px] tracking-[.25em] text-cyan-100/70">THE NEXT CHAPTER</p><h2 className="mx-auto mt-4 max-w-3xl text-3xl font-semibold sm:text-5xl">{t.contactTitle}</h2><p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-slate-300">{t.contact}</p><a href="mailto:contact@hrtlabs.com" className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-xs font-bold text-slate-950">{t.nav[4]}<ArrowUpRight size={15}/></a></div></section>
      <footer className="border-t border-white/10 px-5 py-9 sm:px-8"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-5 text-xs opacity-55 sm:flex-row"><div><b className="tracking-[.2em]">HRT LABS</b><p className="mt-2">HUMANE REVOLUTION TECHNOLOGIES</p></div><div className="sm:text-right">Engineering Intelligence. Empowering Humanity.<br/>© {new Date().getFullYear()} HRT Labs. All rights reserved.</div></div></footer>
    </main>
  );
}
