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
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-4 sm:p-6 text-center animate-in fade-in duration-200">
      <div
        className="w-full max-w-sm rounded-2xl border p-6 sm:p-7 shadow-sm flex flex-col items-center space-y-4"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          color: "var(--text)",
        }}
      >
        <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500">
          <AlertTriangle size={24} />
        </div>

        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold tracking-tight" style={{ color: "var(--text)" }}>
            {isChunkError ? "Page Update Interrupted" : "Section Failed to Load"}
          </h2>
          <p className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
            {isChunkError ? "Tap reload to fetch the latest page." : "Offline data remains safe."}
          </p>
        </div>

        {error?.digest && (
          <p
            className="text-[11px] font-mono py-1 px-2.5 rounded-lg border"
            style={{
              backgroundColor: "var(--surface-2)",
              borderColor: "var(--border)",
              color: "var(--text-muted)",
            }}
          >
            Digest: {error.digest}
          </p>
        )}

        <button
          type="button"
          onClick={handleRetry}
          className="btn-app-primary w-full flex items-center justify-center gap-2 text-xs cursor-pointer"
        >
          <RefreshCw size={15} />
          <span>{isChunkError ? "Reload page" : "Retry loading"}</span>
        </button>
      </div>
    </div>
  );
}
