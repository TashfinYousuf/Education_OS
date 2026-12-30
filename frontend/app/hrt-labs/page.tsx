"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowUpRight, Atom, BrainCircuit, ShieldCheck, GraduationCap, Factory,
  Landmark, BookOpen, Workflow, Layers3, Compass, Sparkles, Github,
  ArrowRight, Globe2, Microscope, Network, Cpu, Fingerprint
} from "lucide-react";

const ventures = [
  { name: "EducationOS", domain: "Education & Institutional Systems", description: "A multi-tenant operating platform connecting institutional administration, academic workflows, admissions, finance and AI-assisted learning.", icon: GraduationCap, status: "Product platform", href: "https://github.com/TashfinYousuf/Education_OS" },
  { name: "AEGIS-X SENTINEL", domain: "Cybersecurity & Digital Defense", description: "An AI-assisted security operations and governance direction focused on visibility, risk, response and accountable cyber defense.", icon: ShieldCheck, status: "Security systems", href: "https://github.com/TashfinYousuf/Cybersecurity_SaaS" },
  { name: "Omni-Brain / Multi AI Agents", domain: "Agentic Intelligence", description: "A modular multi-agent foundation exploring model orchestration, tool execution, memory and coordinated AI workflows.", icon: Network, status: "AI infrastructure", href: "https://github.com/TashfinYousuf/Multi_AI_Agents" },
  { name: "GSTU AI Ecosystem", domain: "Academic Intelligence", description: "An academic knowledge and assistance ecosystem combining institutional RAG, learning workflows and multi-model AI.", icon: BookOpen, status: "Applied research", href: "https://github.com/TashfinYousuf/GSTU-AI-Ecosystem" },
  { name: "Ruhi AI", domain: "Human-Centered Intelligence", description: "A conversational companion concept exploring context, knowledge, memory and supportive human-computer interaction.", icon: BrainCircuit, status: "AI product", href: "https://github.com/TashfinYousuf/Ruhi_AI" },
  { name: "Aura AI", domain: "Embodied & Creative AI", description: "An identity-aware AI companion architecture spanning cognition, memory, voice, visual generation and creative workflows.", icon: Sparkles, status: "AI research", href: "https://github.com/TashfinYousuf/Aura_AI" },
  { name: "Business Ecosystem AI", domain: "Business Intelligence", description: "An integrated business operations direction combining workflow automation, industry intelligence and decision support.", icon: Workflow, status: "Business systems", href: "https://github.com/TashfinYousuf/Business_Ecosystem_AI" },
  { name: "Industrial OS", domain: "Industrial Intelligence", description: "A software foundation for industrial operations, production workflows and AI-assisted operational visibility.", icon: Factory, status: "Industrial systems", href: "https://github.com/TashfinYousuf/Industrial_OS" },
  { name: "Civic AI", domain: "Civic & Governance Technology", description: "A governance-oriented platform direction for evidence, legal knowledge, investigation workflows and institutional accountability.", icon: Landmark, status: "Civic technology", href: "https://github.com/TashfinYousuf/CIVIC_AI" },
  { name: "Islamic AI", domain: "Verified Knowledge Systems", description: "A citation-first knowledge platform emphasizing source provenance, retrieval, verification and governed AI responses.", icon: BookOpen, status: "Knowledge systems", href: "https://github.com/TashfinYousuf/Islamic_AI" },
  { name: "Role AI Assistant", domain: "Professional Digital Twins", description: "A permission-controlled, Bengali-first agentic work OS designed around role-specific context, workflows and human approval.", icon: Fingerprint, status: "Agentic platform", href: "https://github.com/TashfinYousuf/Role_AI_Assistant" },
  { name: "EducationOS Agent", domain: "Developer & Agent Infrastructure", description: "A repository-aware coding agent integration for investigation, review and controlled engineering workflows.", icon: Cpu, status: "Engineering tools", href: "https://github.com/TashfinYousuf/educationos-agent" },
];

const pillars = [
  { n: "01", title: "Frontier Research", text: "Explore difficult problems across AI, intelligent systems, security and human-computer interaction.", icon: Microscope },
  { n: "02", title: "Engineered Products", text: "Turn research into reliable software, platforms and tools with clear real-world utility.", icon: Layers3 },
  { n: "03", title: "Responsible Impact", text: "Build with privacy, security, transparency and meaningful human agency at the center.", icon: Compass },
];

export default function HrtLabsPage() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#070b14] text-white selection:bg-cyan-300/30">
      <div className="pointer-events-none fixed inset-0 -z-0 opacity-40" aria-hidden="true">
        <div className="absolute -top-48 left-1/2 h-[36rem] w-[60rem] -translate-x-1/2 rounded-full bg-blue-600/20 blur-[140px]" />
        <div className="absolute right-[-12rem] top-[42rem] h-[28rem] w-[28rem] rounded-full bg-cyan-500/10 blur-[120px]" />
        <div className="absolute left-[-12rem] top-[90rem] h-[30rem] w-[30rem] rounded-full bg-violet-600/10 blur-[130px]" />
      </div>

      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-6 sm:px-8">
        <a href="#top" className="group flex items-center gap-3" aria-label="HRT Labs home">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-cyan-300/30 bg-white/[0.04] font-black tracking-[-0.12em] text-cyan-100 shadow-[0_0_32px_rgba(34,211,238,.12)]">HRT</span>
          <span><span className="block text-sm font-bold tracking-[0.2em]">HRT LABS</span><span className="block text-[9px] tracking-[0.22em] text-slate-500">HUMANE REVOLUTION TECHNOLOGIES</span></span>
        </a>
        <nav className="hidden items-center gap-8 text-sm text-slate-300 md:flex">
          <a className="transition hover:text-cyan-200" href="#mission">Mission</a>
          <a className="transition hover:text-cyan-200" href="#research">Research</a>
          <a className="transition hover:text-cyan-200" href="#portfolio">Portfolio</a>
          <a className="transition hover:text-cyan-200" href="#principles">Principles</a>
        </nav>
        <a href="https://github.com/TashfinYousuf" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-white transition hover:border-cyan-200/50 hover:bg-white/5">GitHub <ArrowUpRight size={14}/></a>
      </header>

      <section id="top" className="relative z-10 mx-auto grid min-h-[78vh] max-w-7xl items-center gap-14 px-5 pb-24 pt-16 sm:px-8 lg:grid-cols-[1.15fr_.85fr] lg:pt-20">
        <div>
          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/[0.06] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-100"><span className="h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_12px_#67e8f9]"/> Independent Research & Technology</div>
          <h1 className="max-w-4xl text-5xl font-semibold leading-[1.04] tracking-[-0.055em] sm:text-7xl lg:text-[5.6rem]">Engineering intelligence.<br/><span className="bg-gradient-to-r from-cyan-200 via-blue-300 to-violet-300 bg-clip-text text-transparent">Empowering humanity.</span></h1>
          <p className="mt-8 max-w-2xl text-base leading-8 text-slate-300 sm:text-lg">Humane Revolution Technologies is an independent technology and research initiative building intelligent systems, secure digital infrastructure and transformative products for a more capable human future.</p>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <a href="#portfolio" className="inline-flex items-center justify-center gap-2 rounded-full bg-cyan-100 px-7 py-3.5 text-sm font-bold text-slate-950 transition hover:bg-white">Explore our work <ArrowRight size={16}/></a>
            <a href="#mission" className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 px-7 py-3.5 text-sm font-semibold text-white transition hover:border-cyan-200/40 hover:bg-white/5">Discover HRT Labs <ArrowUpRight size={16}/></a>
          </div>
          <div className="mt-14 flex flex-wrap gap-x-8 gap-y-3 border-t border-white/10 pt-6 text-[10px] uppercase tracking-[0.18em] text-slate-500"><span>Research-led</span><span>Security-conscious</span><span>Human-centered</span><span>Built for impact</span></div>
        </div>
        <div className="relative mx-auto w-full max-w-[31rem]">
          <div className="absolute inset-8 rounded-full bg-cyan-400/10 blur-3xl"/>
          <div className="relative aspect-square rounded-[2.5rem] border border-white/10 bg-gradient-to-br from-white/[0.09] via-white/[0.025] to-cyan-300/[0.06] p-5 shadow-2xl shadow-cyan-950/30">
            <div className="absolute inset-5 rounded-[2rem] border border-dashed border-cyan-100/15"/>
            <div className="absolute left-1/2 top-1/2 h-[72%] w-[72%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-200/20"/>
            <div className="absolute left-1/2 top-1/2 h-[52%] w-[52%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-blue-200/20"/>
            <div className="absolute left-1/2 top-1/2 h-[30%] w-[30%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-violet-200/25"/>
            <div className="absolute left-[16%] top-[24%] h-2 w-2 rounded-full bg-cyan-200 shadow-[0_0_22px_8px_rgba(103,232,249,.3)]"/>
            <div className="absolute bottom-[22%] right-[17%] h-2 w-2 rounded-full bg-violet-200 shadow-[0_0_22px_8px_rgba(196,181,253,.3)]"/>
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
              <div className="text-[clamp(4rem,12vw,7.5rem)] font-black leading-none tracking-[-0.13em] text-transparent bg-gradient-to-br from-white via-cyan-100 to-blue-300 bg-clip-text">HRT</div>
              <div className="mt-4 text-[9px] font-semibold uppercase tracking-[0.35em] text-cyan-100/70">Humanity · Research · Technology</div>
            </div>
            <div className="absolute bottom-8 left-8 right-8 flex justify-between text-[9px] uppercase tracking-[0.18em] text-slate-500"><span>Intelligence systems</span><span>Est. vision</span></div>
          </div>
        </div>
      </section>

      <section id="mission" className="relative z-10 border-y border-white/[0.08] bg-white/[0.025]">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-24 sm:px-8 lg:grid-cols-[.75fr_1.25fr]">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-200">01 / Why we exist</p><h2 className="mt-5 text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">A more humane technological future.</h2></div>
          <div className="space-y-7 text-lg leading-9 text-slate-300"><p>We believe technology should expand human potential—not diminish human agency. HRT Labs brings research, engineering and entrepreneurial execution together to solve consequential problems.</p><p>Our work spans frontier AI, cybersecurity, institutional software, knowledge systems and industrial intelligence. Each initiative is an opportunity to turn complex ideas into useful, dependable technology.</p><p className="border-l-2 border-cyan-200/70 pl-6 text-xl font-medium text-white">Technology should not replace humanity&apos;s potential. It should expand it.</p></div>
        </div>
      </section>

      <section id="research" className="relative z-10 mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <div className="mb-14 flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><p className="text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-200">02 / Research & development</p><h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">Where disciplines converge.</h2></div><p className="max-w-xl text-sm leading-7 text-slate-400">An interdisciplinary portfolio connecting foundational research with applied systems, product development and responsible deployment.</p></div>
        <div className="grid gap-4 md:grid-cols-3">
          {pillars.map((p) => {const Icon=p.icon;return <article key={p.n} className="rounded-3xl border border-white/10 bg-white/[0.035] p-7 transition hover:-translate-y-1 hover:border-cyan-200/30"><div className="flex items-center justify-between"><Icon className="text-cyan-200" size={24}/><span className="text-xs tracking-[0.2em] text-slate-600">{p.n}</span></div><h3 className="mt-8 text-xl font-semibold">{p.title}</h3><p className="mt-3 text-sm leading-7 text-slate-400">{p.text}</p></article>})}
        </div>
        <div className="mt-5 grid gap-3 rounded-3xl border border-white/10 bg-gradient-to-r from-blue-950/60 via-slate-900/60 to-violet-950/50 p-7 sm:grid-cols-4">
          {[["Artificial Intelligence","AI & agentic systems"],["Cybersecurity","Resilient digital defense"],["Intelligent Infrastructure","Platforms & automation"],["Human-Centered Systems","Knowledge & empowerment"]].map(([a,b])=><div key={a} className="border-l border-cyan-200/20 pl-4"><div className="text-sm font-semibold text-white">{a}</div><div className="mt-1 text-xs text-slate-400">{b}</div></div>)}
        </div>
      </section>

      <section id="portfolio" className="relative z-10 border-y border-white/[0.08] bg-[#0a101d]">
        <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
          <div className="mb-14"><p className="text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-200">03 / Venture portfolio</p><h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">Ideas, engineered into systems.</h2><p className="mt-5 max-w-2xl text-sm leading-7 text-slate-400">A growing portfolio of independent initiatives. Project scope and maturity vary; visit each repository for implementation details and current development status.</p></div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {ventures.map((v) => {const Icon=v.icon;return <article key={v.name} className="group flex min-h-[18rem] flex-col rounded-3xl border border-white/10 bg-white/[0.025] p-6 transition duration-300 hover:-translate-y-1 hover:border-cyan-200/30 hover:bg-white/[0.045]"><div className="flex items-start justify-between"><span className="grid h-11 w-11 place-items-center rounded-2xl border border-cyan-200/15 bg-cyan-200/[0.06] text-cyan-100"><Icon size={20}/></span><span className="rounded-full border border-white/10 px-3 py-1 text-[9px] uppercase tracking-[0.14em] text-slate-500">{v.status}</span></div><p className="mt-6 text-[9px] font-semibold uppercase tracking-[0.2em] text-cyan-200/70">{v.domain}</p><h3 className="mt-2 text-xl font-semibold tracking-tight">{v.name}</h3><p className="mt-3 flex-1 text-sm leading-6 text-slate-400">{v.description}</p><a href={v.href} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-2 text-xs font-semibold text-slate-200 transition group-hover:text-cyan-100">Explore repository <ArrowUpRight size={14}/></a></article>})}
          </div>
        </div>
      </section>

      <section id="principles" className="relative z-10 mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1fr_1fr]">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-200">04 / Our principles</p><h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">Progress with purpose.</h2><p className="mt-6 max-w-lg text-sm leading-7 text-slate-400">Ambition is meaningful only when matched by engineering discipline, accountability and measurable value.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[["Human agency","People remain informed, empowered and in control."],["Security by design","Privacy, threat modeling and resilience are engineering fundamentals."],["Evidence over claims","Capabilities, maturity and outcomes are described honestly."],["Open learning","Research, iteration and collaboration move the work forward."]].map(([t,d])=><div key={t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"><h3 className="font-semibold">{t}</h3><p className="mt-2 text-xs leading-6 text-slate-400">{d}</p></div>)}
          </div>
        </div>
      </section>

      <section className="relative z-10 px-5 pb-24 sm:px-8">
        <div className="mx-auto max-w-7xl overflow-hidden rounded-[2rem] border border-cyan-100/15 bg-gradient-to-br from-cyan-300/[0.12] via-blue-500/[0.08] to-violet-500/[0.1] px-7 py-14 text-center sm:px-14">
          <Globe2 className="mx-auto text-cyan-100" size={28}/><p className="mt-5 text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-100/70">The next chapter</p><h2 className="mx-auto mt-4 max-w-3xl text-3xl font-semibold tracking-[-0.04em] sm:text-5xl">Build what moves humanity forward.</h2><p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-slate-300">We are building across disciplines, products and possibilities. Explore the work, follow the research and connect with HRT Labs.</p><a href="https://github.com/TashfinYousuf" target="_blank" rel="noreferrer" className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-bold text-slate-950 transition hover:bg-cyan-100">Connect on GitHub <Github size={16}/></a>
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/10 px-5 py-9 sm:px-8"><div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-5 text-xs text-slate-500 sm:flex-row sm:items-center"><div><div className="font-bold tracking-[0.2em] text-slate-200">HRT LABS</div><div className="mt-2">Humane Revolution Technologies</div></div><div className="max-w-lg leading-6 sm:text-right">Engineering Intelligence. Empowering Humanity.<br/>© {new Date().getFullYear()} HRT Labs. All rights reserved.</div></div></footer>
    </main>
  );
}
