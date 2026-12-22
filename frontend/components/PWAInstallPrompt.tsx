"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, X, Smartphone } from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

const SEEN_KEY = "educationos_install_prompt_seen_v2";

export default function PWAInstallPrompt() {
  const pathname = usePathname();
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [ios, setIos] = useState(false);
  const [iosGuide, setIosGuide] = useState(false);

  useEffect(() => {
    const host = window.location.hostname.toLowerCase();
    const platformHosts = new Set([
      "educationosbd.com",
      "www.educationosbd.com",
      "app.educationosbd.com",
      "admin.educationosbd.com",
      "localhost",
      "127.0.0.1",
    ]);
    const isPlatformHost = platformHosts.has(host) || host.endsWith(".vercel.app");
    if (!isPlatformHost) return;

    const isInstalled = window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setStandalone(isInstalled);
    const isAppleMobile = /iphone|ipad|ipod/i.test(navigator.userAgent);
    setIos(isAppleMobile);

    let alreadySeen = false;
    try {
      alreadySeen = sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {
      alreadySeen = true;
    }

    const markSeen = () => {
      try { sessionStorage.setItem(SEEN_KEY, "1"); } catch { /* storage may be blocked */ }
    };

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
      if (!isInstalled && !alreadySeen) {
        markSeen();
        setVisible(true);
      }
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    if (isAppleMobile && !isInstalled && !alreadySeen) {
      markSeen();
      setVisible(true);
    }

    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  const dismiss = () => {
    setVisible(false);
    setIosGuide(false);
  };

  const install = async () => {
    if (prompt) {
      await prompt.prompt();
      await prompt.userChoice;
      setPrompt(null);
      setVisible(false);
    } else if (ios) {
      setIosGuide(true);
    }
  };

  if (standalone || !visible || pathname?.startsWith("/school") || pathname?.startsWith("/portal")) return null;

  return (
    <>
      <aside className="fixed bottom-4 left-4 right-4 z-[1000] rounded-2xl border border-blue-400/30 bg-slate-950 p-4 text-white shadow-2xl sm:left-auto sm:right-6 sm:w-96" aria-label="EducationOS app installation">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600"><Smartphone size={19}/></span>
            <div>
              <p className="text-sm font-bold">Install EducationOS</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">Add the institutional workspace to your device for faster access.</p>
            </div>
          </div>
          <button type="button" onClick={dismiss} aria-label="Dismiss install prompt" className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"><X size={17}/></button>
        </div>
        <button type="button" onClick={install} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold hover:bg-blue-500"><Download size={15}/>Install app</button>
      </aside>
      {iosGuide && <div className="fixed inset-0 z-[1100] flex items-end justify-center bg-black/70 p-4 sm:items-center">
        <section className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 text-white">
          <div className="flex items-center justify-between"><h2 className="font-bold">Install on iPhone or iPad</h2><button type="button" onClick={dismiss} aria-label="Close guide"><X size={18}/></button></div>
          <p className="text-sm text-slate-300">In Safari, tap Share, then choose “Add to Home Screen”.</p>
          <button type="button" onClick={dismiss} className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold">Got it</button>
        </section>
      </div>}
    </>
  );
}
