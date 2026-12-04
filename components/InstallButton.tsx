"use client";

import React, { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

export function InstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem("vision_install_dismissed") === "1") {
        return;
      }
    } catch {}

    const handleBeforeInstallPrompt = (e: Event) => {
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault();
      // Stash the event so it can be triggered later.
      setDeferredPrompt(e);
      // Update UI notify the user they can install the PWA
      setIsVisible(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    // Check if the app is already installed
    if (window.matchMedia("(display-mode: standalone)").matches) {
      setIsVisible(false);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    // Show the install prompt
    deferredPrompt.prompt();

    // Wait for the user to respond to the prompt
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`User response to the install prompt: ${outcome}`);

    // We've used the prompt, and can't use it again, throw it away
    setDeferredPrompt(null);
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-[calc(84px+env(safe-area-inset-bottom))] left-4 right-4 z-[90] md:bottom-8 md:left-auto md:right-8 md:w-80">
      <div className="bg-[var(--surface)] rounded-[14px] shadow-xl border border-[var(--border)] overflow-hidden animate-in fade-in duration-150">
        <div className="p-4 flex items-start gap-3">
          <div className="bg-[var(--primary)] p-2.5 rounded-xl flex-shrink-0">
            <Download className="w-5 h-5 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-bold text-[var(--text)]">Install Vision Learn</h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 line-clamp-2">
              Add to home screen for fast offline access.
            </p>
          </div>
          <button 
            type="button"
            onClick={() => {
              try {
                window.sessionStorage.setItem("vision_install_dismissed", "1");
              } catch {}
              setIsVisible(false);
            }}
            aria-label="Dismiss install banner"
            className="min-w-[44px] min-h-[44px] -mt-2 -mr-2 flex items-center justify-center hover:bg-[var(--surface-2)] rounded-xl transition-colors text-[var(--text-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-4 pb-4">
          <button
            type="button"
            onClick={handleInstallClick}
            className="btn-app-primary w-full cursor-pointer"
          >
            Install app
          </button>
        </div>
      </div>
    </div>
  );
}
