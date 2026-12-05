"use client";

import { useEffect } from "react";
import { AlertCircle, RefreshCw, Home } from "lucide-react";
import Link from "next/link";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Root error boundary caught error:", error);
  }, [error]);

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}
    >
      <div
        className="max-w-sm w-full rounded-2xl p-6 sm:p-7 border shadow-sm text-center space-y-5 animate-in fade-in zoom-in-95 duration-200"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          color: "var(--text)",
        }}
      >
        <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500">
          <AlertCircle size={24} />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-base sm:text-lg font-bold tracking-tight" style={{ color: "var(--text)" }}>
            Something went wrong
          </h2>
          {error?.digest && (
            <p
              className="text-[11px] font-mono py-1 px-2.5 rounded-lg border inline-block"
              style={{
                backgroundColor: "var(--surface-2)",
                borderColor: "var(--border)",
                color: "var(--text-muted)",
              }}
            >
              Digest: {error.digest}
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="btn-app-primary flex-1 text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw size={15} />
            <span>Retry</span>
          </button>
          <Link
            href="/dashboard"
            className="btn-app-secondary flex-1 text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home size={15} />
            <span>Dashboard</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
