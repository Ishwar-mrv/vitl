"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getOfflineData, OFFLINE_KEYS } from "@/lib/offline-store";

/**
 * Client-side entry router for authenticated students landing on `/`.
 * Keeping `/` as a 200 OK response (instead of an HTTP 307 redirect) prevents
 * Service Worker `opaqueredirect` caching failures and preserves the SplashScreen.
 */
export function HomeEntryClient() {
  const router = useRouter();

  useEffect(() => {
    if (typeof window === "undefined") return;

    let cancelled = false;
    const navigateSafely = async () => {
      if (navigator.onLine) {
        router.replace("/dashboard");
        return;
      }

      // Check whether cached Home (/dashboard) data/HTML exists offline
      const hasSavedHome =
        Boolean(getOfflineData(OFFLINE_KEYS.DASHBOARD)) ||
        Boolean(getOfflineData(OFFLINE_KEYS.PROFILE));

      let hasCachedHtml = false;
      if ("caches" in window) {
        try {
          const match = await caches.match("/dashboard", { ignoreSearch: true });
          hasCachedHtml = Boolean(match);
        } catch {}
      }

      if (cancelled) return;

      // Allow SplashScreen animation to play cleanly via client navigation instead of hard reload
      if (hasSavedHome || hasCachedHtml) {
        router.replace("/dashboard");
        return;
      }

      const splashDone = sessionStorage.getItem("vision_learn_splash_seen");
      window.setTimeout(() => {
        if (!cancelled) {
          router.replace("/login");
        }
      }, splashDone ? 100 : 1200);
    };

    navigateSafely();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--text)] px-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="w-9 h-9 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium text-[var(--text-muted)]">
          Opening Vision Learn...
        </p>
      </div>
    </main>
  );
}
