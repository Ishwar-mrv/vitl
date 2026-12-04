"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, AlertCircle, Loader2, User, Lock, Eye, EyeOff, ArrowLeft } from "lucide-react";
import Image from "next/image";
import { clearAllOfflineData } from "@/lib/offline-store";

export default function LoginPage() {
  const router = useRouter();
  const [studentId, setStudentId] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const prefillId = params.get("studentId");
      if (prefillId) {
        setStudentId(prefillId);
      }
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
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
    <main className="min-h-screen flex items-center justify-center px-4 py-6 safe-top-bar pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-slate-50 relative overflow-hidden">
      {/* Background Decor */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none overflow-hidden">
        <div className="absolute -top-24 -left-24 w-72 h-72 bg-indigo-100 rounded-full blur-3xl opacity-50" />
        <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-blue-50 rounded-full blur-3xl opacity-50" />
      </div>
      
      <div className="relative w-full max-w-sm">
        <div className="bg-white p-6 md:p-8 rounded-[2rem] shadow-2xl shadow-indigo-100/50 border border-slate-100 z-10">
          {/* Back Action */}
          <div className="mb-3 -mt-1">
            <button
              type="button"
              onClick={() => router.push("/")}
              aria-label="Go back to welcome screen"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 hover:text-indigo-600 -ml-2 px-3 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer touch-manipulation"
            >
              <ArrowLeft size={18} className="text-slate-900" />
              <span>Back</span>
            </button>
          </div>

          <div className="mb-6 text-center flex flex-col items-center">
            <div className="w-16 h-16 relative flex items-center justify-center mb-3">
              <Image 
                src="https://res.cloudinary.com/ddiooxxks/image/upload/f_auto,q_auto/logo_unnut8.png" 
                alt="Vision IT Logo" 
                fill 
                className="object-contain"
              />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight mb-1">
              Vision Learn
            </h1>
            <p className="text-sm text-slate-600 font-normal">Access your learning dashboard</p>
          </div>

          {error && (
            <div role="alert" className="mb-5 p-3 text-sm bg-rose-50 text-rose-700 rounded-xl border border-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="font-semibold">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-student-id" className="text-xs font-semibold uppercase tracking-wider text-slate-800 ml-1 block">Student ID</label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <User className="h-4 w-4 text-slate-700 group-focus-within:text-indigo-600 transition-colors" />
                </div>
                <input
                  id="login-student-id"
                  type="text"
                  required
                  placeholder="Enter Student ID (e.g., VIT001)"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border-2 border-slate-200 focus:border-indigo-600 focus:bg-white outline-none transition-all font-normal text-sm text-slate-900 placeholder:text-slate-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="text-xs font-semibold uppercase tracking-wider text-slate-800 ml-1 block">Password</label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Lock className="h-4 w-4 text-slate-700 group-focus-within:text-indigo-600 transition-colors" />
                </div>
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-xl bg-slate-50 border-2 border-slate-200 focus:border-indigo-600 focus:bg-white outline-none transition-all font-normal text-sm text-slate-900 placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 min-w-[44px] flex items-center justify-center text-slate-700 hover:text-indigo-600 transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="btn-app-primary w-full mt-2 bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-100 flex items-center justify-center gap-2 cursor-pointer"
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
            <p className="text-sm text-slate-700 font-normal">
              Don&apos;t have an account?{" "}
              <Link
                href="/?signup=true"
                className="inline-flex items-center min-h-[44px] px-1 font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
              >
                Sign Up
              </Link>
            </p>
          </div>

          <div className="mt-6 text-center">
            <p className="text-slate-600 text-xs font-normal tracking-tight">
              Empowering Digital Skills
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
