"use client";

import React, { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

declare global {
  interface Window {
    __visionDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

const DISMISS_STORAGE_KEY = "vision_install_banner_dismissed";

export function InstallButton() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showManualHint, setShowManualHint] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: window-controls-overlay)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;

    if (isStandalone) {
      setIsVisible(false);
      return;
    }

    let isCancelled = false;
    let dismissed = false;
    try {
      dismissed = window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === "1";
    } catch {}

    const ua = window.navigator.userAgent;
    const iosDevice =
      /iPad|iPhone|iPod/.test(ua) ||
      (window.navigator.platform === "MacIntel" &&
        window.navigator.maxTouchPoints > 1);
    setIsIOS(iosDevice);

    const activatePrompt = (promptEvent: BeforeInstallPromptEvent) => {
      setDeferredPrompt(promptEvent);
      setShowManualHint(false);
      setIsClosing(false);
      setIsVisible(true);
    };

    // Consume prompt if it already fired before React hydrated
    if (!dismissed && window.__visionDeferredInstallPrompt) {
      activatePrompt(window.__visionDeferredInstallPrompt);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__visionDeferredInstallPrompt = promptEvent;
      if (!dismissed) {
        activatePrompt(promptEvent);
      } else {
        setDeferredPrompt(promptEvent);
      }
    };

    const handleEarlyPromptReady = () => {
      if (window.__visionDeferredInstallPrompt) {
        if (!dismissed) {
          activatePrompt(window.__visionDeferredInstallPrompt);
        } else {
          setDeferredPrompt(window.__visionDeferredInstallPrompt);
        }
      }
    };

    const handleOpenInstallCard = () => {
      dismissed = false;
      try {
        window.sessionStorage.removeItem(DISMISS_STORAGE_KEY);
      } catch {}
      const captured = window.__visionDeferredInstallPrompt;
      if (captured) {
        setDeferredPrompt(captured);
      }
      setShowManualHint(false);
      setIsClosing(false);
      setIsVisible(true);
    };

    const handleAppInstalled = () => {
      window.__visionDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      setIsVisible(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("vision:beforeinstallprompt", handleEarlyPromptReady);
    window.addEventListener("vision:open-install-card", handleOpenInstallCard);
    window.addEventListener("appinstalled", handleAppInstalled);
    window.addEventListener("vision:appinstalled", handleAppInstalled);

    // Fallback: show animated banner even if browser hasn't re-fired beforeinstallprompt
    // (e.g. iOS Safari, Chrome prompt cooldown, or dev environment)
    let fallbackTimer: number | null = null;
    if (!dismissed) {
      fallbackTimer = window.setTimeout(async () => {
        if (isCancelled) return;
        try {
          const nav = window.navigator as Navigator & {
            getInstalledRelatedApps?: () => Promise<Array<unknown>>;
          };
          if (typeof nav.getInstalledRelatedApps === "function") {
            const apps = await nav.getInstalledRelatedApps();
            if (apps.length > 0) return;
          }
        } catch {}

        if (!isCancelled) {
          setIsClosing(false);
          setIsVisible(true);
        }
      }, 500);
    }

    return () => {
      isCancelled = true;
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("vision:beforeinstallprompt", handleEarlyPromptReady);
      window.removeEventListener("vision:open-install-card", handleOpenInstallCard);
      window.removeEventListener("appinstalled", handleAppInstalled);
      window.removeEventListener("vision:appinstalled", handleAppInstalled);
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, []);

  const handleDismiss = () => {
    try {
      window.sessionStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {}
    setIsClosing(true);
    window.setTimeout(() => {
      setIsVisible(false);
      setIsClosing(false);
    }, 180);
  };

  const handleInstallClick = async () => {
    const promptToUse = deferredPrompt ?? window.__visionDeferredInstallPrompt;
    if (!promptToUse) {
      setShowManualHint(true);
      return;
    }

    await promptToUse.prompt();
    const { outcome } = await promptToUse.userChoice;
    console.log(`User response to the install prompt: ${outcome}`);

    window.__visionDeferredInstallPrompt = null;
    setDeferredPrompt(null);

    if (outcome === "accepted") {
      setIsVisible(false);
    } else {
      handleDismiss();
    }
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-[calc(84px+env(safe-area-inset-bottom))] left-4 right-4 max-w-[260px] mx-auto z-[90] md:bottom-6 md:left-auto md:right-6 md:mx-0 md:w-[260px]">
      <div
        className={`bg-[var(--surface)] rounded-[14px] shadow-[0_14px_38px_-10px_rgba(37,99,235,0.28)] border border-[var(--primary)]/30 overflow-hidden transition-all duration-200 ${
          isClosing
            ? "opacity-0 translate-y-3 scale-95 pointer-events-none"
            : "install-banner-enter"
        }`}
      >
        <div className="p-3.5 flex items-start gap-2.5">
          <div className="relative flex-shrink-0">
            <span
              aria-hidden="true"
              className="install-icon-ring absolute inset-0 rounded-xl bg-[var(--primary)]/50 pointer-events-none"
            />
            <div className="relative bg-[var(--primary)] p-2 rounded-xl shadow-sm shadow-[var(--primary)]/40">
              <Download className="install-arrow-nudge w-4 h-4 text-white" />
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-bold text-[var(--text)] leading-tight">Install Vision Learn</h3>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5 line-clamp-2 leading-snug">
              {isIOS
                ? "Tap Share and choose 'Add to Home Screen' for fast offline access."
                : "Add to home screen for fast offline access."}
            </p>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install banner"
            className="min-w-[36px] min-h-[36px] -mt-1.5 -mr-1.5 flex items-center justify-center hover:bg-[var(--surface-2)] hover:scale-105 active:scale-95 rounded-xl transition-all text-[var(--text-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <div className="px-3.5 pb-3.5 space-y-2">
            <div className="flex items-center gap-2 rounded-xl bg-[var(--surface-2)] px-2.5 py-2 text-[11px] text-[var(--text-muted)] border border-[var(--border)]">
              <Share className="w-3.5 h-3.5 text-[var(--primary)] flex-shrink-0" />
              <span>Share button &rarr; Add to Home Screen</span>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              className="btn-app-primary install-cta-sheen w-full cursor-pointer shadow-md shadow-[var(--primary)]/25"
            >
              Got it
            </button>
          </div>
        ) : showManualHint ? (
          <div className="px-3.5 pb-3.5 space-y-2">
            <p className="rounded-xl bg-[var(--surface-2)] px-2.5 py-2 text-[11px] text-[var(--text-muted)] border border-[var(--border)]">
              Open your browser menu (&vellip; or install icon in the address bar) and select{" "}
              <span className="font-semibold text-[var(--text)]">Install app</span> or{" "}
              <span className="font-semibold text-[var(--text)]">Add to home screen</span>.
            </p>
            <button
              type="button"
              onClick={handleDismiss}
              className="btn-app-primary w-full cursor-pointer"
            >
              Got it
            </button>
          </div>
        ) : (
          <div className="px-3.5 pb-3.5">
            <button
              type="button"
              onClick={handleInstallClick}
              className="btn-app-primary install-cta-sheen w-full cursor-pointer shadow-md shadow-[var(--primary)]/25 hover:shadow-lg hover:shadow-[var(--primary)]/35"
            >
              Install app
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
