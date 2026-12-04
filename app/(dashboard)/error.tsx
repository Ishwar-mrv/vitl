"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isChunkError =
    error?.name === "ChunkLoadError" ||
    error?.message?.includes("Loading chunk") ||
    error?.message?.includes("ChunkLoadError");

  useEffect(() => {
    if (isChunkError && typeof window !== "undefined") {
      try {
        const key = "vision_chunk_reload_at";
        const last = Number(window.sessionStorage.getItem(key) || 0);
        if (Date.now() - last > 10000) {
          window.sessionStorage.setItem(key, String(Date.now()));
          window.location.reload();
          return;
        }
      } catch {}
      console.warn("Dashboard chunk load timed out:", error?.message);
      return;
    }
    console.error("Dashboard section error caught:", error);
  }, [error, isChunkError]);

  const handleRetry = () => {
    if (isChunkError && typeof window !== "undefined") {
      window.location.reload();
      return;
    }
    reset();
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center animate-in fade-in duration-200">
      <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 mb-4 shadow-sm">
        <AlertTriangle size={30} />
      </div>

      <h2 className="text-xl font-bold text-slate-900 tracking-tight mb-2">
        {isChunkError ? "Page Update Interrupted" : "Section Failed to Load"}
      </h2>
      <p className="text-sm text-slate-500 max-w-md mb-6 leading-relaxed">
        {isChunkError
          ? "A page script timed out while loading. Reload to fetch the latest version — your offline data remains safe."
          : "An error occurred while loading this section of the dashboard. Your other tabs and offline data remain safe."}
      </p>

      {error?.digest && (
        <p className="text-[11px] font-mono text-slate-400 bg-slate-100 py-1 px-3 rounded-lg border border-slate-200 mb-6">
          Digest: {error.digest}
        </p>
      )}

      <button
        type="button"
        onClick={handleRetry}
        className="btn-app-primary flex items-center justify-center gap-2 cursor-pointer"
      >
        <RefreshCw size={16} />
        {isChunkError ? "Reload page" : "Retry loading"}
      </button>
    </div>
  );
}
