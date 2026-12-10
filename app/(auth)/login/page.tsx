"use client";

import { useState, useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, Loader2, User, Lock, Eye, EyeOff, ArrowLeft, WifiOff } from "lucide-react";
import Image from "next/image";
import { clearAllOfflineData } from "@/lib/offline-store";

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export default function LoginPage() {
  const router = useRouter();
  const [studentId, setStudentId] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const isOffline = useSyncExternalStore(
    subscribeOnlineStatus,
    () => !navigator.onLine,
    () => false
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const prefillId = params.get("studentId");
      if (prefillId) {
        setStudentId(prefillId);
      }

      if (navigator.onLine) {
        router.prefetch("/");
        router.prefetch("/dashboard");
      }
    }
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError("You are currently offline. Connect to the internet to sign in.");
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Invalid Student ID or Password.");
        setIsLoading(false);
        return;
      }

      // Purge any residual offline data from previous student to prevent data bleed on shared devices
      await clearAllOfflineData();

      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      console.error("Auth error:", err);
      setError("An unexpected error occurred.");
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-6 safe-top-bar pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-[var(--bg)] text-[var(--text)] relative overflow-hidden">
      {/* Subtle Background Glow */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none overflow-hidden">
        <div
          className="absolute -top-24 -left-24 w-72 h-72 rounded-full blur-3xl"
          style={{ backgroundColor: "color-mix(in srgb, var(--primary) 16%, transparent)" }}
        />
        <div
          className="absolute -bottom-24 -right-24 w-72 h-72 rounded-full blur-3xl"
          style={{ backgroundColor: "color-mix(in srgb, var(--primary) 12%, transparent)" }}
        />
      </div>
      
      <div className="relative w-full max-w-sm">
        <div className="bg-[var(--surface)] p-6 md:p-8 rounded-[20px] border border-[var(--border)] z-10">
          {/* Back Action */}
          <div className="mb-3 -mt-1">
            <button
              type="button"
              onClick={() => router.push("/")}
              aria-label="Go back to welcome screen"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text)] hover:text-[#60A5FA] -ml-2 px-3 rounded-xl hover:bg-[var(--surface-2)] transition-colors cursor-pointer touch-manipulation"
            >
              <ArrowLeft size={18} />
              <span>Back</span>
            </button>
          </div>

          <div className="mb-6 text-center flex flex-col items-center">
            <div
              className="w-16 h-16 rounded-2xl p-1.5 relative flex items-center justify-center mb-3 border border-[var(--border)] overflow-hidden"
              style={{ backgroundColor: "#FFFFFF" }}
            >
              <Image 
                src="/logo.png" 
                alt="Vision IT Logo" 
                fill 
                unoptimized
                priority
                className="object-contain p-1.5"
              />
            </div>
            <h1 className="text-2xl font-bold text-[var(--text)] tracking-tight">
              Vision Learn
            </h1>
          </div>

          {isOffline && (
            <div className="mb-4 p-2.5 text-xs bg-amber-500/12 text-amber-700 dark:text-amber-300 rounded-xl border border-amber-500/30 flex items-center gap-2 font-medium">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>Offline mode — connect to internet to sign in.</span>
            </div>
          )}

          {error && (
            <div role="alert" className="mb-5 p-3 text-sm bg-rose-500/12 text-rose-600 dark:text-rose-300 rounded-xl border border-rose-500/30 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="font-semibold">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-student-id" className="text-xs font-semibold uppercase tracking-wider text-[var(--text)] ml-1 block">Student ID</label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <User className="h-4 w-4 text-[var(--text-muted)] group-focus-within:text-[#60A5FA] transition-colors" />
                </div>
                <input
                  id="login-student-id"
                  type="text"
                  required
                  placeholder="Enter Student ID (e.g., VIT001)"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-[var(--primary)] outline-none transition-all font-normal text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="text-xs font-semibold uppercase tracking-wider text-[var(--text)] ml-1 block">Password</label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Lock className="h-4 w-4 text-[var(--text-muted)] group-focus-within:text-[#60A5FA] transition-colors" />
                </div>
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] focus:border-[var(--primary)] outline-none transition-all font-normal text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 min-w-[44px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="btn-app-primary w-full mt-2 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Signing in...
                </>
              ) : (
                "Sign in"
              )}
            </button>
          </form>

          {/* Sign Up Link */}
          <div className="mt-5 text-center">
            <p className="text-sm text-[var(--text-muted)] font-normal">
              Don&apos;t have an account?{" "}
              <Link
                href="/?signup=true"
                className="inline-flex items-center min-h-[44px] px-1 font-semibold text-blue-600 dark:text-[#60A5FA] hover:underline"
              >
                Sign Up
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
