"use client";

import { useEffect, useState, useCallback, memo, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import packageJson from "@/package.json";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import {
  LayoutDashboard,
  BookOpen,
  FileText,
  PenTool,
  User,
  LogOut,
  Menu,
  X,
  Bell,
  Calendar,
  CheckCircle2,
  Wallet,
  Plus,
  ListOrdered,
  LayoutList,
  Award,
  UserCheck,
  SlidersHorizontal,
  ShieldCheck,
  Globe,
  ChevronLeft
} from "lucide-react";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { SyncStatus } from "@/components/SyncStatus";
import { GlobalSearch } from "@/components/GlobalSearch";
import { ThemeToggle, applyThemePreference, ThemePreference } from "@/components/ui/ThemeToggle";
import { getOfflineData, saveOfflineData, OFFLINE_KEYS, handleStudentLogout } from "@/lib/offline-store";

const sidebarLinks = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "My Courses", href: "/courses", icon: BookOpen },
  { name: "Tests", href: "/tests", icon: FileText },
  { name: "Calendar", href: "/calendar", icon: Calendar },
  { name: "Attendance", href: "/attendance", icon: CheckCircle2 },
  { name: "Certificates", href: "/certificates", icon: Award },
  { name: "My Fees", href: "/fees", icon: Wallet },
  { name: "Profile", href: "/settings", icon: User },
];

const NavLink = memo(({
  href,
  icon: Icon,
  name,
  isActive,
  unreadCount,
  onClick,
  hasSubmenu,
  isSubmenuOpen,
  onToggleSubmenu
}: any) => (
  <div
    className={`relative flex items-center justify-between px-3.5 min-h-[44px] py-1.5 rounded-xl transition-all duration-150 group ${
      isActive
        ? "font-semibold"
        : "font-medium hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
    }`}
    style={
      isActive
        ? {
            backgroundColor: "color-mix(in srgb, var(--primary) 12%, transparent)",
            color: "var(--text)",
          }
        : {
            color: "var(--text-muted)",
          }
    }
  >
    {isActive && (
      <span
        aria-hidden="true"
        className="absolute left-0 top-1/2 -translate-y-1/2 w-[3.5px] h-5 rounded-r-full transition-all duration-150"
        style={{ backgroundColor: "var(--primary)" }}
      />
    )}
    <Link
      href={href}
      prefetch={true}
      onClick={onClick}
      aria-current={isActive ? "page" : undefined}
      className="flex items-center gap-3 flex-1 min-w-0 min-h-[40px]"
    >
      <Icon
        size={18}
        strokeWidth={isActive ? 2.2 : 1.85}
        className="shrink-0 transition-colors"
        style={{ color: isActive ? "var(--primary)" : "currentColor" }}
      />
      <span className="text-sm truncate">{name}</span>
    </Link>
    {name === "Notifications" && unreadCount > 0 && (
      <span
        className="text-white text-xs font-bold px-1.5 py-0.5 rounded-full shrink-0"
        style={{ backgroundColor: "var(--danger)" }}
      >
        {unreadCount}
      </span>
    )}
    {hasSubmenu && (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggleSubmenu?.();
        }}
        title={isSubmenuOpen ? "Close list" : "Open Series and Syllabus"}
        aria-label={isSubmenuOpen ? "Close list" : "Open Series and Syllabus"}
        className={`min-w-[36px] min-h-[36px] flex items-center justify-center -mr-1 rounded-lg transition-transform duration-150 shrink-0 cursor-pointer ${
          isSubmenuOpen ? "rotate-45" : ""
        }`}
        style={{ color: isActive ? "var(--primary)" : "var(--text-muted)" }}
      >
        <Plus size={16} className="stroke-[2.5]" />
      </button>
    )}
  </div>
));

function ClassesSubmenuContent({ onSubLinkClick }: { onSubLinkClick?: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isOnCurriculum = pathname === "/curriculum";
  const currentTab = searchParams.get("tab") || "series";

  const isSeriesActive = isOnCurriculum && currentTab === "series";
  const isSyllabusActive = isOnCurriculum && currentTab === "syllabus";

  return (
    <div className="pl-4 pr-1 py-1 space-y-1 border-l-2 border-[var(--border)] ml-4 my-1 animate-in fade-in slide-in-from-top-1 duration-150">
      <Link
        href="/curriculum?tab=series"
        prefetch={true}
        onClick={onSubLinkClick}
        className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors group ${isSeriesActive
            ? "bg-blue-500/15 text-blue-600 dark:text-[#60A5FA] font-bold"
            : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          }`}
      >
        <ListOrdered size={14} className={isSeriesActive ? "text-blue-600 dark:text-[#60A5FA]" : "text-[var(--text-muted)] group-hover:text-[var(--text)]"} />
        <span className="flex-1">Series</span>
      </Link>
      <Link
        href="/curriculum?tab=syllabus"
        prefetch={true}
        onClick={onSubLinkClick}
        className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors group ${isSyllabusActive
            ? "bg-blue-500/15 text-blue-600 dark:text-[#60A5FA] font-bold"
            : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          }`}
      >
        <LayoutList size={14} className={isSyllabusActive ? "text-blue-600 dark:text-[#60A5FA]" : "text-[var(--text-muted)] group-hover:text-[var(--text)]"} />
        <span className="flex-1">Syllabus</span>
      </Link>
    </div>
  );
}

const ClassesSubmenu = memo(({ onSubLinkClick }: { onSubLinkClick?: () => void }) => (
  <Suspense fallback={null}>
    <ClassesSubmenuContent onSubLinkClick={onSubLinkClick} />
  </Suspense>
));

const MobileBottomLink = memo(({ href, icon: Icon, name, isActive }: any) => (
  <Link
    href={href}
    prefetch={true}
    aria-current={isActive ? "page" : undefined}
    className={`relative flex-1 min-w-0 flex flex-col items-center justify-center gap-1 py-1.5 px-0.5 min-h-[48px] rounded-xl transition-colors duration-150 touch-manipulation ${
      isActive
        ? "text-blue-600 dark:text-[#60A5FA] font-semibold"
        : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] font-medium"
    }`}
  >
    <span
      className={`flex items-center justify-center w-11 h-7 rounded-full transition-colors duration-150 ${
        isActive ? "bg-blue-500/18 dark:bg-blue-400/16" : ""
      }`}
    >
      <Icon size={18} strokeWidth={isActive ? 2.25 : 1.85} />
    </span>
    <span className="text-xs leading-none tracking-tight truncate max-w-full">{name}</span>
  </Link>
));

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isClassesSubmenuOpen, setIsClassesSubmenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [student, setStudent] = useState<any>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const supabase = createClient();
  const { permission, requestPermission } = usePushNotifications(student?.id);

  const isUnadmitted = Boolean(
    student?.is_unadmitted ||
    student?.admission_status === "unadmitted" ||
    student?.admission_status === "pending" ||
    student?.status === "unadmitted" ||
    student?.status === "pending" ||
    (student?.enrollments_count !== undefined && student?.enrollments_count === 0)
  );

  // Sync and apply theme preference (Light / Dark / System, default = System)
  useEffect(() => {
    const applySavedTheme = () => {
      if (typeof window === "undefined") return;
      const saved = (localStorage.getItem("vision_pref_theme") as ThemePreference | null) || "System";
      const validPref: ThemePreference =
        saved === "Light" || saved === "Dark" || saved === "System" ? saved : "System";
      applyThemePreference(validPref);
    };

    applySavedTheme();

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    window.addEventListener("vision_theme_change", applySavedTheme);
    window.addEventListener("storage", applySavedTheme);
    mediaQuery.addEventListener("change", applySavedTheme);
    return () => {
      window.removeEventListener("vision_theme_change", applySavedTheme);
      window.removeEventListener("storage", applySavedTheme);
      mediaQuery.removeEventListener("change", applySavedTheme);
    };
  }, []);

  // Close logout modal on Escape
  useEffect(() => {
    if (!isLogoutConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoggingOut) {
        setIsLogoutConfirmOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isLogoutConfirmOpen, isLoggingOut]);

  const displayedLinks = isUnadmitted
    ? [
        { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
        { name: "Courses", href: "/courses", icon: BookOpen },
        { name: "Profile", href: "/settings", icon: User },
      ]
    : sidebarLinks;

  // Protect enrolled-only routes from unadmitted users
  useEffect(() => {
    if (isUnadmitted) {
      const restrictedRoutes = ["/calendar", "/attendance", "/certificates", "/fees", "/tests"];
      if (restrictedRoutes.some((route) => pathname.startsWith(route))) {
        router.replace("/dashboard");
      }
    }
  }, [isUnadmitted, pathname, router]);

  const requestLogoutConfirm = (e: React.MouseEvent | React.FormEvent) => {
    e.preventDefault();
    if (isLoggingOut) return;
    setIsLogoutConfirmOpen(true);
  };

  const confirmLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    await handleStudentLogout();
  };

  // Auto-refresh when internet is restored so user never has to manually refresh
  useEffect(() => {
    const handleReconnected = () => {
      router.refresh();
    };

    window.addEventListener("online", handleReconnected);
    window.addEventListener("vision_online_reconnected", handleReconnected);
    return () => {
      window.removeEventListener("online", handleReconnected);
      window.removeEventListener("vision_online_reconnected", handleReconnected);
    };
  }, [router]);

  // Pre-warm offline cache with authenticated student pages (both HTML documents & RSC streams)
  // so client-side navigation AND cold offline app launches work seamlessly offline
  useEffect(() => {
    if (typeof window === "undefined" || !("caches" in window) || !navigator.onLine) return;

    const pagesToWarm = [
      "/dashboard",
      "/courses",
      "/settings",
      "/attendance",
      "/fees",
      "/tests",
      "/curriculum",
      "/offline"
    ];

    const warmCaches = async () => {
      try {
        const [appCache, rscCache] = await Promise.all([
          caches.open("app-pages"),
          caches.open("next-rsc-payloads")
        ]);

        pagesToWarm.forEach((url) => {
          // 1. Warm full HTML document
          fetch(url, { credentials: "same-origin" })
            .then((response) => {
              if (response.ok && !response.redirected && response.status === 200) {
                appCache.put(url, response.clone());
              }
            })
            .catch(() => {});

          // 2. Warm Next.js RSC stream for client-side Link navigations
          fetch(url, { credentials: "same-origin", headers: { RSC: "1" } })
            .then((response) => {
              if (response.ok && !response.redirected && response.status === 200) {
                rscCache.put(url, response.clone());
              }
            })
            .catch(() => {});
        });
      } catch (err) {
        console.warn("[PWA] Error pre-warming caches:", err);
      }
    };

    // Run slightly deferred to avoid competing with initial page load
    const timeout = setTimeout(warmCaches, 1200);
    return () => clearTimeout(timeout);
  }, []);

  // Safe client-side offline hydration (prevents React 19 hydration mismatch)
  useEffect(() => {
    const cached = getOfflineData<any>(OFFLINE_KEYS.PROFILE);
    if (cached) {
      setStudent(cached);
    }
  }, []);

  // Auto-request permission on first login if not denied
  useEffect(() => {
    if (student?.id && permission === 'default') {
      requestPermission();
    }
  }, [student, permission, requestPermission]);

  useEffect(() => {
    let activeChannel: any;

    const setupRealtime = async (studentId: string) => {
      // 1. Initial count fetch
      const { count } = await supabase
        .from("user_notifications")
        .select("*", { count: "exact", head: true })
        .eq("user_id", studentId)
        .eq("is_read", false);
      setUnreadCount(count || 0);

      // 2. Setup SINGLE channel
      const channelId = `vision_realtime_${studentId}`;

      // Clean up any existing channel with same ID first to be safe
      supabase.removeChannel(supabase.channel(channelId));

      activeChannel = supabase
        .channel(channelId)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'user_notifications', filter: `user_id=eq.${studentId}` },
          async () => {
            const { count: newCount } = await supabase
              .from("user_notifications")
              .select("*", { count: "exact", head: true })
              .eq("user_id", studentId)
              .eq("is_read", false);
            setUnreadCount(newCount || 0);
          }
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'materials' }, () => router.refresh())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tests' }, () => router.refresh())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'assignments' }, () => router.refresh())
        .subscribe();
    };

    const fetchStudentData = async () => {
      try {
        const res = await fetch("/api/auth/profile");
        if (res.ok) {
          const studentData = await res.json();
          setStudent(studentData);
          saveOfflineData(OFFLINE_KEYS.PROFILE, studentData);
          await setupRealtime(studentData.id);
        }
      } catch (err) {
        console.error("Error fetching student profile:", err);
      }
    };

    fetchStudentData();

    return () => {
      if (activeChannel) {
        supabase.removeChannel(activeChannel);
      }
    };
  }, [supabase, router]);

  // Global Active Time Tracker & Supabase Sync
  useEffect(() => {
    if (!student?.id) return;

    const studentId = student.id;
    const todayStr = new Date().toISOString().split('T')[0];

    // Local accumulation
    let accumulatedSeconds = 0;
    let isSyncing = false;

    const syncToDatabase = async (secondsToAdd: number) => {
      if (secondsToAdd <= 0 || isSyncing) return;
      isSyncing = true;
      try {
        const res = await fetch('/api/user/active-time', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ secondsToAdd }),
          keepalive: true,
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          console.warn("[Active Tracker] Server sync response:", errData?.error || res.statusText);
          accumulatedSeconds += secondsToAdd;
        }
      } catch (err: any) {
        // Network or offline — restore accumulated seconds to sync later
        accumulatedSeconds += secondsToAdd;
        console.warn("[Active Tracker] Sync postponed (offline or busy)");
      } finally {
        isSyncing = false;
      }
    };

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        accumulatedSeconds += 1;

        // Also update local storage so it reflects instantly on dashboard
        let newTotal = accumulatedSeconds;
        let todaySecs = 0;
        try {
          const key = `vision_active_seconds_${studentId}`;
          const currentTotal = parseInt(localStorage.getItem(key) || '0', 10);
          newTotal = currentTotal + 1;
          localStorage.setItem(key, String(newTotal));

          const dailyKey = `vision_daily_active_${studentId}`;
          let dailyMap: Record<string, number> = {};
          try {
            dailyMap = JSON.parse(localStorage.getItem(dailyKey) || '{}');
          } catch (e) {
            dailyMap = {};
          }
          dailyMap[todayStr] = (dailyMap[todayStr] || 0) + 1;
          localStorage.setItem(dailyKey, JSON.stringify(dailyMap));
          todaySecs = dailyMap[todayStr];
        } catch (storageErr) {
          // localStorage may be disabled or restricted in private browsing mode
        }

        // Dispatch tick event for curriculum minutes learnt card
        try {
          window.dispatchEvent(new CustomEvent("vision_active_time_tick", {
            detail: { totalSeconds: newTotal, todaySeconds: todaySecs }
          }));
        } catch (eventErr) {
          // ignore event errors in restricted contexts
        }

        // Periodically sync every 60 seconds (prevents request flooding and server lockup)
        if (accumulatedSeconds >= 60 && !isSyncing) {
          const secondsToSync = accumulatedSeconds;
          accumulatedSeconds = 0;
          syncToDatabase(secondsToSync);
        }
      }
    }, 1000);

    // Sync pending on visibility change or unload
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && accumulatedSeconds > 0 && !isSyncing) {
        const secondsToSync = accumulatedSeconds;
        accumulatedSeconds = 0;
        syncToDatabase(secondsToSync);
      }
    };

    const handleBeforeUnload = () => {
      if (accumulatedSeconds > 0 && !isSyncing) {
        const secondsToSync = accumulatedSeconds;
        accumulatedSeconds = 0;
        syncToDatabase(secondsToSync);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      // Final flush if any pending seconds
      if (accumulatedSeconds > 0 && !isSyncing) {
        const secondsToSync = accumulatedSeconds;
        accumulatedSeconds = 0;
        syncToDatabase(secondsToSync);
      }
    };
  }, [student?.id]);

  return (
    <div
      className="min-h-screen flex transition-colors duration-150"
      style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}
    >
      {/* Sidebar - Desktop (Fixed during page scroll) */}
      <aside
        className="hidden lg:flex w-64 border-r flex-col fixed inset-y-0 left-0 z-30 h-screen transition-colors duration-150"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div className="px-5 pt-5 pb-4">
          <Link href="/dashboard" className="flex items-center gap-2.5 rounded-xl">
            <div className="w-9 h-9 relative flex items-center justify-center shrink-0">
              <Image
                src="https://res.cloudinary.com/ddiooxxks/image/upload/f_auto,q_auto/logo_unnut8.png"
                alt="Vision IT Logo"
                width={36}
                height={36}
                className="object-contain"
                priority
              />
            </div>
            <div className="flex flex-col">
              <span className="text-base font-bold tracking-tight leading-none" style={{ color: "var(--text)" }}>Vision Learn</span>
              <span className="text-[11px] font-medium mt-1 leading-none" style={{ color: "var(--text-muted)" }}>v{packageJson.version}</span>
            </div>
          </Link>
        </div>

        <nav className="flex-1 px-3 py-1 space-y-1 overflow-y-auto scrollbar-hide" aria-label="Main navigation">
          {displayedLinks.map((link) => {
            const isClasses = link.name === "My Classes";
            const isItemActive =
              pathname === link.href ||
              (link.href === "/courses" && pathname.startsWith("/curriculum"));
            return (
              <div key={link.href}>
                <NavLink
                  {...link}
                  isActive={isItemActive}
                  unreadCount={unreadCount}
                  hasSubmenu={isClasses}
                  isSubmenuOpen={isClassesSubmenuOpen}
                  onToggleSubmenu={() => setIsClassesSubmenuOpen((prev) => !prev)}
                  onClick={isClasses ? () => setIsClassesSubmenuOpen(true) : undefined}
                />
                {isClasses && isClassesSubmenuOpen && (
                  <ClassesSubmenu />
                )}
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t" style={{ borderColor: "var(--border)" }}>
          <form action="/api/logout" method="POST" onSubmit={requestLogoutConfirm}>
            <button
              type="submit"
              disabled={isLoggingOut}
              className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors font-semibold text-sm disabled:opacity-50 cursor-pointer hover:bg-rose-500/10"
              style={{ color: "var(--danger)" }}
            >
              <LogOut size={18} />
              <span>{isLoggingOut ? "Logging out..." : "Logout"}</span>
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar - Mobile */}
      <aside
        className={`fixed inset-y-0 left-0 w-72 border-r z-50 transform transition-transform duration-200 lg:hidden flex flex-col ${isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"}`}
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div className="p-6 flex justify-between items-center shrink-0">
          <Link href="/dashboard" className="flex items-center gap-3">
            <div className="w-10 h-10 relative flex items-center justify-center shrink-0">
              <Image
                src="https://res.cloudinary.com/ddiooxxks/image/upload/f_auto,q_auto/logo_unnut8.png"
                alt="Vision IT Logo"
                width={40}
                height={40}
                className="object-contain"
                priority
              />
            </div>
            <div className="flex flex-col">
              <span className="text-lg font-bold leading-none" style={{ color: "var(--text)" }}>Vision Learn</span>
              <span className="text-xs font-medium mt-1" style={{ color: "var(--text-muted)" }}>v{packageJson.version}</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-label="Close mobile menu"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X size={22} />
          </button>
        </div>
        <nav className="px-4 space-y-1.5 flex-1 overflow-y-auto custom-scrollbar pb-4" aria-label="Mobile drawer navigation">
          {displayedLinks.map((link) => {
            const isClasses = link.name === "My Classes";
            return (
              <div key={link.href}>
                <NavLink
                  {...link}
                  isActive={pathname === link.href || (link.href === "/courses" && pathname.startsWith("/curriculum"))}
                  unreadCount={unreadCount}
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    if (isClasses) setIsClassesSubmenuOpen(true);
                  }}
                  hasSubmenu={isClasses}
                  isSubmenuOpen={isClassesSubmenuOpen}
                  onToggleSubmenu={() => setIsClassesSubmenuOpen((prev) => !prev)}
                />
                {isClasses && isClassesSubmenuOpen && (
                  <ClassesSubmenu onSubLinkClick={() => setIsMobileMenuOpen(false)} />
                )}
              </div>
            );
          })}
        </nav>
        <div className="p-4 border-t shrink-0" style={{ borderColor: "var(--border)" }}>
          <form action="/api/logout" method="POST" onSubmit={requestLogoutConfirm}>
            <button
              type="submit"
              disabled={isLoggingOut}
              className="w-full min-h-[44px] flex items-center gap-3 px-4 py-3 rounded-xl transition-colors font-semibold text-sm disabled:opacity-50 cursor-pointer hover:bg-rose-500/10"
              style={{ color: "var(--danger)" }}
            >
              <LogOut size={18} />
              <span>{isLoggingOut ? "Logging out..." : "Logout"}</span>
            </button>
          </form>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Navbar - Safe area aware with 44px tap targets */}
        <header
          className="safe-top-bar min-h-[60px] border-b flex items-center justify-between px-3 sm:px-6 lg:px-8 sticky top-0 z-30 transition-colors duration-150 gap-2"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            aria-label="Open mobile menu"
            className="min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-xl lg:hidden cursor-pointer touch-manipulation"
            style={{ color: "var(--text-muted)" }}
          >
            <Menu size={20} />
          </button>

          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <GlobalSearch />
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <ThemeToggle />

            <Link
              href="/notifications"
              aria-label={`View notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl relative touch-manipulation hover:bg-[var(--surface-2)] transition-colors"
              style={{ color: "var(--text-muted)" }}
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span
                  className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full border"
                  style={{ backgroundColor: "var(--danger)", borderColor: "var(--surface)" }}
                />
              )}
            </Link>

            <div className="h-5 w-[1px] mx-0.5 hidden sm:block" style={{ backgroundColor: "var(--border)" }} />

            <Link
              href="/settings"
              aria-label="Open student profile and settings"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center gap-2 rounded-xl hover:opacity-90 transition-opacity touch-manipulation"
            >
              <div className="text-right hidden sm:block">
                <p className="text-xs font-bold leading-tight" style={{ color: "var(--text)" }}>{student?.name || "Loading..."}</p>
                <p className="text-xs font-medium leading-none" style={{ color: "var(--text-muted)" }}>Student</p>
              </div>
              <div
                className="w-9 h-9 rounded-full text-white flex items-center justify-center font-bold text-xs uppercase overflow-hidden"
                style={{ backgroundColor: "var(--primary)" }}
              >
                {student?.photo_url ? (
                  <img
                    src={student.photo_url}
                    alt={student?.name || "Student avatar"}
                    width={36}
                    height={36}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                ) : student?.name ? (
                  student.name.substring(0, 2)
                ) : (
                  <User size={16} className="text-white" />
                )}
              </div>
            </Link>
          </div>
        </header>

        {/* Global Offline / Sync Status Pill */}
        <SyncStatus />

        <main className="mobile-main-scroll w-full max-w-7xl mx-auto overflow-x-hidden min-w-0 flex-1">
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        {!isMobileMenuOpen && (
          <nav
            aria-label="Primary mobile navigation"
            className="lg:hidden fixed bottom-0 left-0 right-0 backdrop-blur-md border-t px-1.5 py-1 pb-[max(0.375rem,env(safe-area-inset-bottom))] z-50 flex items-stretch gap-0.5"
            style={{
              backgroundColor: "color-mix(in srgb, var(--surface) 94%, transparent)",
              borderColor: "var(--border)",
            }}
          >
            {isUnadmitted ? (
              <>
                <MobileBottomLink href="/dashboard" icon={LayoutDashboard} name="Home" isActive={pathname === '/dashboard'} />
                <MobileBottomLink href="/courses" icon={BookOpen} name="Courses" isActive={pathname === '/courses'} />
                <MobileBottomLink href="/settings" icon={User} name="Profile" isActive={pathname === '/settings'} />
              </>
            ) : (
              <>
                <MobileBottomLink href="/dashboard" icon={LayoutDashboard} name="Home" isActive={pathname === '/dashboard'} />
                <MobileBottomLink href="/courses" icon={BookOpen} name="Courses" isActive={pathname === '/courses' || pathname.startsWith('/curriculum')} />
                <MobileBottomLink href="/calendar" icon={Calendar} name="Calendar" isActive={pathname === '/calendar'} />
                <MobileBottomLink href="/attendance" icon={CheckCircle2} name="Attendance" isActive={pathname === '/attendance'} />
                <MobileBottomLink href="/tests" icon={FileText} name="Tests" isActive={pathname === '/tests'} />
              </>
            )}
          </nav>
        )}
      </div>

      {/* Logout Confirmation Dialog */}
      {isLogoutConfirmOpen && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-confirm-title"
          onClick={() => {
            if (!isLoggingOut) setIsLogoutConfirmOpen(false);
          }}
        >
          <div
            className="w-full max-w-sm rounded-[14px] p-6 space-y-4 border"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h2 id="logout-confirm-title" className="text-base font-bold" style={{ color: "var(--text)" }}>
                Log out of Vision Learn?
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                You will need to sign in again with your student credentials to sync new updates.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => setIsLogoutConfirmOpen(false)}
                className="btn-app-secondary px-4 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={confirmLogout}
                className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-white transition-opacity cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: "var(--danger)" }}
              >
                {isLoggingOut ? "Logging out..." : "Log out"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
