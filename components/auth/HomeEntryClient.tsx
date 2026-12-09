"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Client-side entry router for authenticated students landing on `/`.
 * Keeping `/` as a 200 OK response (instead of an HTTP 307 redirect) prevents
 * Service Worker `opaqueredirect` caching failures when launching offline.
 */
export function HomeEntryClient() {
  const router = useRouter();

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!navigator.onLine) {
      window.location.replace("/offline");
      return;
    }

    router.replace("/dashboard");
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
