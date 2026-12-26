"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, Bell, X, Smartphone } from "lucide-react";
import { subscribeToPushNotifications, registerServiceWorker } from "@/lib/pushNotification";

export const PWA_PROMPT_SESSION_KEY = "educationos_pwa_prompt_dismissed_v1";
export const PWA_NOTIF_SESSION_KEY = "educationos_notif_prompt_seen_v1";

function isDismissedThisSession(): boolean {
  try {
    return typeof window !== "undefined" && window.sessionStorage.getItem(PWA_PROMPT_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

function markDismissedThisSession(): void {
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(PWA_PROMPT_SESSION_KEY, "1");
    }
  } catch {
    // Ignore storage quota/privacy-mode errors
  }
}

export default function PWAInstallPrompt() {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [isPlatformHost, setIsPlatformHost] = useState(false);
  const [dismissedForSession, setDismissedForSession] = useState(true);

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
    const isPlatform = platformHosts.has(host) || host.endsWith(".vercel.app");

    if (!isPlatform) {
      // A custom school domain must never inherit EducationOS PWA identity or cache.
      // Remove any previously installed EducationOS worker on this origin.
      if ("serviceWorker" in navigator) {
        void navigator.serviceWorker.getRegistrations().then((registrations) =>
          Promise.all(
            registrations
              .filter((registration) => {
                const workerUrl =
                  registration.active?.scriptURL ||
                  registration.waiting?.scriptURL ||
                  registration.installing?.scriptURL;
                if (!workerUrl) return false;
                try {
                  return new URL(workerUrl).origin === window.location.origin &&
                    new URL(workerUrl).pathname === "/sw.js";
                } catch {
                  return false;
                }
              })
              .map((registration) => registration.unregister())
          )
        );
      }
      if ("caches" in window) {
        void caches.keys().then((keys) =>
          Promise.all(
            keys
              .filter((key) => key.startsWith("educationos-shell-") || key.startsWith("educationos-static-"))
              .map((key) => caches.delete(key))
          )
        );
      }
      return;
    }

    setIsPlatformHost(true);
    const alreadyDismissed = isDismissedThisSession();
    setDismissedForSession(alreadyDismissed);
    // Register EducationOS PWA only on platform-owned hosts.
    registerServiceWorker();

    // 2. Check standalone display mode (already installed)
    const isInStandaloneMode =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;
    setIsStandalone(isInStandaloneMode);

    // 3. Detect iOS Safari
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIosDevice);
    if (isIosDevice && !isInStandaloneMode && !alreadyDismissed) {
      setShowInstallBanner(true);
    }

    // 4. Listen for Chrome/Edge/Android beforeinstallprompt
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      if (!isInStandaloneMode && !isDismissedThisSession()) {
        setShowInstallBanner(true);
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    // Check if notifications already granted; if default, surface subtle prompt at most once per session
    if (typeof window !== "undefined" && "Notification" in window) {
      setPushEnabled(Notification.permission === "granted");
      try {
        if (
          Notification.permission === "default" &&
          !isInStandaloneMode &&
          window.sessionStorage.getItem(PWA_NOTIF_SESSION_KEY) !== "1" &&
          !alreadyDismissed
        ) {
          window.sessionStorage.setItem(PWA_NOTIF_SESSION_KEY, "1");
          setShowInstallBanner(true);
        }
      } catch {
        // Ignore sessionStorage restrictions
      }
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const handleDismiss = () => {
    markDismissedThisSession();
    setDismissedForSession(true);
    setShowInstallBanner(false);
    setShowIOSGuide(false);
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choiceResult = await deferredPrompt.userChoice;
      markDismissedThisSession();
      setDismissedForSession(true);
      if (choiceResult.outcome === "accepted") {
        setShowInstallBanner(false);
      }
      setDeferredPrompt(null);
    } else if (isIOS) {
      markDismissedThisSession();
      setDismissedForSession(true);
      setShowInstallBanner(false);
      setShowIOSGuide(true);
    }
  };

  const handleEnableNotifications = async () => {
    const res = await subscribeToPushNotifications(localStorage.getItem("user_role") || "teacher");
    if (res.success) {
      setPushEnabled(true);
      alert("EducationOS Notifications & Reminders are now active!");
    } else {
      alert(res.message);
    }
  };

  if (!isPlatformHost) return null;
  if (pathname?.startsWith("/school") || pathname?.startsWith("/portal")) return null;
  if (isStandalone && pushEnabled) return null;

  return (
    <>
      {/* Floating Install & Reminder Bar — shown at most once per browser session */}
      {(!isStandalone && !dismissedForSession && showInstallBanner) && (
        <div
          role="region"
          aria-label="Install EducationOS App"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-40 bg-[#0c0c0e] border border-blue-500/30 text-white p-4 rounded-3xl shadow-2xl space-y-3 animate-in slide-in-from-bottom-5"
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-blue-600 rounded-xl text-white">
                <Smartphone size={18} />
              </div>
              <div>
                <h4 className="text-xs font-bold">Install EducationOS App</h4>
                <p className="text-[11px] text-gray-400">Install on device for offline attendance & quick access.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install prompt for this session"
              className="text-gray-400 hover:text-white p-1 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <X size={15} />
            </button>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleInstallClick}
              className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-95"
            >
              <Download size={14} />
              <span>Install App</span>
            </button>

            {!pushEnabled && (
              <button
                type="button"
                onClick={handleEnableNotifications}
                aria-label="Enable push notifications"
                className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold flex items-center gap-1 transition-all"
                title="Enable Push Reminders"
              >
                <Bell size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* iOS Safari 'Add to Home Screen' Step Guide */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div className="bg-[#0f0f11] border border-white/10 text-white rounded-3xl p-6 w-full max-w-sm space-y-4 shadow-2xl">
            <div className="flex justify-between items-center">
              <h4 className="font-bold text-sm">Install on iPhone / iPad</h4>
              <button type="button" onClick={handleDismiss} aria-label="Close guide" className="text-gray-400 hover:text-white">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-gray-400 leading-relaxed">
              Apple Safari does not allow 1-click prompts. Follow these 2 steps:
            </p>
            <div className="text-xs space-y-2 bg-white/5 p-3 rounded-2xl">
              <div>1. Tap the <strong>Share</strong> button (box with upward arrow) at the bottom of Safari.</div>
              <div>2. Scroll down and tap <strong>Add to Home Screen</strong>.</div>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              className="w-full py-2.5 bg-blue-600 text-white text-xs font-bold rounded-xl"
            >
              Understood
            </button>
          </div>
        </div>
      )}
    </>
  );
}