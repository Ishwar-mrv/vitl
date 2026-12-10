"use client";

import { useEffect, useRef, useState, useCallback, type ComponentType } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  BellRing,
  Bell,
  X,
  ArrowRight,
  Info,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  FileText,
  BookOpen,
  Calendar,
  CreditCard,
  Award,
  Clock,
  Loader2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  isNotificationSoundEnabled,
  playNotificationSound,
  setNotificationSoundEnabled,
  unlockNotificationSound,
} from "@/lib/notification-sound";

interface PushHookControls {
  permission: NotificationPermission;
  hasChecked?: boolean;
  isSubscribed: boolean;
  isLoading: boolean;
  error: string | null;
  requestPermission: () => Promise<boolean>;
}

interface FloatingNotificationsProps {
  studentId: string | null;
  isUnadmitted?: boolean;
  pushState: PushHookControls;
}

interface FloatingToastItem {
  localId: string;
  dbId?: string;
  title: string;
  body: string;
  type: string;
  url: string;
  createdAt: number;
}

interface ApiNotificationRow {
  id: string;
  is_read: boolean;
  created_at: string;
  notifications?:
    | { title?: string | null; message?: string | null; type?: string | null }
    | Array<{ title?: string | null; message?: string | null; type?: string | null }>
    | null;
}

const ROUTE_BY_TYPE: Record<string, { href: string; cta: string; label: string }> = {
  test: { href: "/tests", cta: "Open Tests", label: "Test" },
  assignment: { href: "/assignments", cta: "Open Assignments", label: "Assignment" },
  assignment_graded: { href: "/assignments", cta: "View Grade", label: "Graded" },
  material: { href: "/materials", cta: "Open Materials", label: "Material" },
  schedule: { href: "/calendar", cta: "Open Calendar", label: "Schedule" },
  fee_payment: { href: "/fees", cta: "View Fees", label: "Payment" },
  fee_reminder: { href: "/fees", cta: "Pay Fees", label: "Fee Alert" },
  attendance: { href: "/attendance", cta: "View Attendance", label: "Attendance" },
  attendance_reminder: { href: "/attendance", cta: "Check Attendance", label: "Reminder" },
  daily_absent_reminder: { href: "/attendance", cta: "Check Attendance", label: "Absent Alert" },
  daily_class_reminder: { href: "/calendar", cta: "View Schedule", label: "Class Today" },
  course_progress: { href: "/curriculum", cta: "Continue Class", label: "Progress" },
  pending_course_reminder: { href: "/curriculum", cta: "Resume Learning", label: "Resume" },
};

function ToastCountdownBar({ durationMs }: { durationMs: number }) {
  const [shrunk, setShrunk] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setShrunk(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  return (
    <div className="h-[3px] w-full bg-black/5 dark:bg-white/10 overflow-hidden">
      <div
        className="h-full origin-left transition-all ease-linear"
        style={{
          backgroundColor: "var(--primary)",
          width: shrunk ? "0%" : "100%",
          transitionDuration: `${durationMs}ms`,
        }}
      />
    </div>
  );
}

const ICON_BY_TYPE: Record<
  string,
  { icon: ComponentType<{ size?: number; className?: string }>; accentBg: string; accentText: string }
> = {
  info: { icon: Info, accentBg: "bg-blue-500/15", accentText: "text-blue-500" },
  success: { icon: CheckCircle2, accentBg: "bg-emerald-500/15", accentText: "text-emerald-500" },
  warning: { icon: AlertTriangle, accentBg: "bg-amber-500/15", accentText: "text-amber-500" },
  alert: { icon: AlertCircle, accentBg: "bg-rose-500/15", accentText: "text-rose-500" },
  test: { icon: FileText, accentBg: "bg-indigo-500/15", accentText: "text-indigo-500" },
  assignment: { icon: FileText, accentBg: "bg-violet-500/15", accentText: "text-violet-500" },
  assignment_graded: { icon: Award, accentBg: "bg-emerald-500/15", accentText: "text-emerald-500" },
  material: { icon: BookOpen, accentBg: "bg-sky-500/15", accentText: "text-sky-500" },
  schedule: { icon: Calendar, accentBg: "bg-amber-500/15", accentText: "text-amber-500" },
  fee_payment: { icon: CreditCard, accentBg: "bg-emerald-500/15", accentText: "text-emerald-500" },
  fee_reminder: { icon: CreditCard, accentBg: "bg-rose-500/15", accentText: "text-rose-500" },
  attendance: { icon: CheckCircle2, accentBg: "bg-teal-500/15", accentText: "text-teal-500" },
  attendance_reminder: { icon: Clock, accentBg: "bg-amber-500/15", accentText: "text-amber-500" },
  daily_absent_reminder: { icon: Clock, accentBg: "bg-amber-500/15", accentText: "text-amber-500" },
  daily_class_reminder: { icon: Calendar, accentBg: "bg-blue-500/15", accentText: "text-blue-500" },
  course_progress: { icon: BookOpen, accentBg: "bg-blue-500/15", accentText: "text-blue-500" },
  pending_course_reminder: { icon: BookOpen, accentBg: "bg-blue-500/15", accentText: "text-blue-500" },
};

const RESTRICTED_PREFIXES = [
  "/calendar",
  "/attendance",
  "/certificates",
  "/fees",
  "/tests",
  "/assignments",
  "/materials",
  "/curriculum",
];

const MAX_SEEN_IDS = 60;
const PUSH_PROMPT_DISMISS_KEY = "vision_push_prompt_dismissed";
const DEDUP_WINDOW_MS = 120_000;
const POLL_INTERVAL_MS = 25_000;
const TOAST_AUTO_DISMISS_MS = 8_000;

function readSeenIds(storageKey: string): string[] {
  try {
    const raw = window.localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function writeSeenIds(storageKey: string, ids: string[]) {
  try {
    const deduped = Array.from(new Set(ids)).slice(-MAX_SEEN_IDS);
    window.localStorage.setItem(storageKey, JSON.stringify(deduped));
  } catch {}
}

function normalizeFingerprint(title: string, body: string): string {
  return `${title.trim().toLowerCase()}|${body.trim().toLowerCase()}`;
}

export function FloatingNotifications({
  studentId,
  isUnadmitted = false,
  pushState,
}: FloatingNotificationsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [toasts, setToasts] = useState<FloatingToastItem[]>([]);
  const [showPushPrompt, setShowPushPrompt] = useState(false);
  const [promptError, setPromptError] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const recentFingerprintsRef = useRef<Map<string, number>>(new Map());
  const timersRef = useRef<Map<string, number>>(new Map());

  const resolveHref = useCallback(
    (type: string, explicitUrl?: string): string => {
      const normalizedType = String(type || "info").toLowerCase();
      let target =
        explicitUrl && explicitUrl.startsWith("/")
          ? explicitUrl
          : ROUTE_BY_TYPE[normalizedType]?.href || "/notifications";

      if (
        isUnadmitted &&
        RESTRICTED_PREFIXES.some((prefix) => target.startsWith(prefix))
      ) {
        target = "/notifications";
      }
      return target;
    },
    [isUnadmitted]
  );

  const dismissToast = useCallback((localId: string) => {
    const timer = timersRef.current.get(localId);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(localId);
    }
    setToasts((prev) => prev.filter((item) => item.localId !== localId));
  }, []);

  const pushFloatingToast = useCallback(
    (incoming: Omit<FloatingToastItem, "localId" | "createdAt">) => {
      if (typeof window === "undefined") return;
      if (window.localStorage.getItem("vision_pref_content_notif") === "false") return;

      const now = Date.now();
      const fingerprint = normalizeFingerprint(incoming.title, incoming.body);
      const lastSeenAt = recentFingerprintsRef.current.get(fingerprint);
      if (lastSeenAt && now - lastSeenAt < DEDUP_WINDOW_MS) {
        return;
      }
      recentFingerprintsRef.current.set(fingerprint, now);

      // Prune stale fingerprints
      for (const [key, ts] of recentFingerprintsRef.current.entries()) {
        if (now - ts > DEDUP_WINDOW_MS) {
          recentFingerprintsRef.current.delete(key);
        }
      }

      const localId = `${now}-${Math.random().toString(36).slice(2, 7)}`;
      const item: FloatingToastItem = {
        ...incoming,
        localId,
        createdAt: now,
      };

      setToasts((prev) => [item, ...prev].slice(0, 2));
      playNotificationSound(incoming.type);

      const timer = window.setTimeout(() => {
        dismissToast(localId);
      }, TOAST_AUTO_DISMISS_MS);
      timersRef.current.set(localId, timer);
    },
    [dismissToast]
  );

  // Sync unread badge + surface unseen unread DB notifications cleanly
  useEffect(() => {
    unlockNotificationSound();
    const syncSoundId = window.requestAnimationFrame(() => {
      setSoundOn(isNotificationSoundEnabled());
    });
    if (!studentId || typeof window === "undefined") {
      return () => window.cancelAnimationFrame(syncSoundId);
    }

    let isCancelled = false;
    const storageKey = `vision_seen_toast_notifs_${studentId}`;

    const pollLatestNotifications = async () => {
      if (!navigator.onLine || document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/notifications?limit=5&offset=0", {
          credentials: "same-origin",
        });
        if (!res.ok || isCancelled) return;
        const data = await res.json();

        if (typeof data.unreadCount === "number") {
          window.dispatchEvent(
            new CustomEvent("vision:notifications-updated", {
              detail: { unreadCount: data.unreadCount },
            })
          );
        }

        if (!Array.isArray(data.notifications) || isCancelled) return;
        const seenIds = readSeenIds(storageKey);
        const seenSet = new Set(seenIds);
        const now = Date.now();
        const maxAgeMs = 48 * 60 * 60 * 1000;
        const newIdsToRecord: string[] = [];
        const itemsToSurface: Array<Omit<FloatingToastItem, "localId" | "createdAt">> = [];

        for (const row of data.notifications as ApiNotificationRow[]) {
          if (!row?.id || row.is_read || seenSet.has(row.id)) continue;

          const notif = Array.isArray(row.notifications)
            ? row.notifications[0]
            : row.notifications;
          const title = notif?.title?.trim() || "New Update";
          const body = notif?.message?.trim() || "";
          const type = String(notif?.type || "info").toLowerCase();

          // Always record unread ID once inspected so page reloads never replay stale items
          newIdsToRecord.push(row.id);

          const rowTime = row.created_at ? new Date(row.created_at).getTime() : now;
          const isRecent = Number.isNaN(rowTime) || now - rowTime <= maxAgeMs;
          const fingerprint = normalizeFingerprint(title, body);
          const pushedRecently = recentFingerprintsRef.current.has(fingerprint);

          if (isRecent && !pushedRecently && pathname !== "/notifications") {
            itemsToSurface.push({
              dbId: row.id,
              title,
              body,
              type,
              url: resolveHref(type),
            });
          }
        }

        if (newIdsToRecord.length > 0) {
          writeSeenIds(storageKey, [...seenIds, ...newIdsToRecord]);
        }

        itemsToSurface
          .slice(0, 2)
          .reverse()
          .forEach((toast) => pushFloatingToast(toast));
      } catch {
        // Ignore transient network errors while switching between offline/online
      }
    };

    const initialTimer = window.setTimeout(pollLatestNotifications, 1200);
    const interval = window.setInterval(pollLatestNotifications, POLL_INTERVAL_MS);
    const handleResume = () => {
      if (document.visibilityState === "visible") {
        pollLatestNotifications();
      }
    };

    window.addEventListener("focus", handleResume);
    window.addEventListener("online", pollLatestNotifications);
    document.addEventListener("visibilitychange", handleResume);

    return () => {
      isCancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      window.removeEventListener("focus", handleResume);
      window.removeEventListener("online", pollLatestNotifications);
      document.removeEventListener("visibilitychange", handleResume);
    };
  }, [studentId, pathname, resolveHref, pushFloatingToast]);

  // Listen to Service Worker push arrivals for instant foreground floating alert
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type !== "VISION_PUSH_RECEIVED") return;
      const payload = (event.data.payload || {}) as {
        title?: string;
        body?: string;
        type?: string;
        url?: string;
      };
      const title = payload.title?.trim() || "Vision Learn";
      const body = payload.body?.trim() || "You have a new institute notification.";
      const type = String(payload.type || "info").toLowerCase();
      pushFloatingToast({
        title,
        body,
        type,
        url: resolveHref(type, payload.url),
      });
    };

    navigator.serviceWorker.addEventListener("message", handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", handleSwMessage);
    };
  }, [pushFloatingToast, resolveHref]);

  // Floating Web Push Opt-In Prompt when permission === "default"
  useEffect(() => {
    if (
      !studentId ||
      typeof window === "undefined" ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      process.env.NODE_ENV === "development"
    ) {
      return;
    }

    const pushDisabled = window.localStorage.getItem("vision_pref_push_notif") === "false";
    const dismissedThisSession = window.sessionStorage.getItem(PUSH_PROMPT_DISMISS_KEY) === "1";

    const needsDefaultOptIn = pushState.permission === "default";
    const needsSyncRecovery =
      Boolean(pushState.hasChecked) &&
      pushState.permission === "granted" &&
      !pushState.isSubscribed &&
      Boolean(pushState.error);

    if (
      (!needsDefaultOptIn && !needsSyncRecovery) ||
      pushState.isSubscribed ||
      pushDisabled ||
      dismissedThisSession ||
      !navigator.onLine
    ) {
      const hideTimer = window.setTimeout(() => setShowPushPrompt(false), 0);
      return () => window.clearTimeout(hideTimer);
    }

    const timer = window.setTimeout(() => {
      setShowPushPrompt(true);
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [
    studentId,
    pushState.permission,
    pushState.hasChecked,
    pushState.isSubscribed,
    pushState.error,
  ]);

  // Cleanup auto-dismiss timers on unmount
  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      activeTimers.forEach((timerId) => window.clearTimeout(timerId));
      activeTimers.clear();
    };
  }, []);

  const handleOpenToast = async (toast: FloatingToastItem) => {
    dismissToast(toast.localId);
    if (toast.dbId) {
      try {
        const res = await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: toast.dbId }),
          keepalive: true,
        });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (typeof data.unreadCount === "number") {
            window.dispatchEvent(
              new CustomEvent("vision:notifications-updated", {
                detail: { unreadCount: data.unreadCount },
              })
            );
          }
        }
      } catch {}
    }
    router.push(toast.url || "/notifications");
  };

  const handleEnablePush = async () => {
    setPromptError(null);
    const ok = await pushState.requestPermission();
    if (ok) {
      setShowPushPrompt(false);
      pushFloatingToast({
        title: "Push Alerts Enabled",
        body: "Ab aapko classes, tests aur fee reminders ke live alerts milenge.",
        type: "success",
        url: "/notifications",
      });
    } else {
      const fallbackMsg =
        typeof window !== "undefined" && "Notification" in window && window.Notification.permission === "denied"
          ? "Browser ne notifications block ki hain. Site settings me Allow karein."
          : pushState.error || "Push alerts enable nahi ho sake. Dubara try karein.";
      setPromptError(fallbackMsg);
    }
  };

  const handleDismissPushPrompt = () => {
    try {
      window.sessionStorage.setItem(PUSH_PROMPT_DISMISS_KEY, "1");
    } catch {}
    setShowPushPrompt(false);
  };

  if (toasts.length === 0 && !showPushPrompt) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-[calc(66px+env(safe-area-inset-top))] left-3 right-3 sm:left-auto sm:right-6 sm:w-[376px] z-[95] flex flex-col gap-2.5 pointer-events-none"
    >
      {toasts.map((toast) => {
        const visual = ICON_BY_TYPE[toast.type] || ICON_BY_TYPE.info;
        const Icon = visual.icon;
        const routeMeta = ROUTE_BY_TYPE[toast.type];
        const ctaLabel = routeMeta?.cta || "Open Notice";
        const typeLabel = routeMeta?.label || "Notice";

        return (
          <div
            key={toast.localId}
            role="status"
            className="pointer-events-auto rounded-2xl border overflow-hidden shadow-[0_18px_42px_-12px_rgba(15,23,42,0.28)] backdrop-blur-xl animate-in slide-in-from-top-3 fade-in duration-200"
            style={{
              backgroundColor: "color-mix(in srgb, var(--surface) 97%, transparent)",
              borderColor: "color-mix(in srgb, var(--primary) 22%, var(--border))",
              color: "var(--text)",
            }}
          >
            <div className="p-3.5 flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl ${visual.accentBg} ${visual.accentText} flex items-center justify-center shrink-0 mt-0.5 ring-1 ring-inset ring-black/5 dark:ring-white/10`}
              >
                <Icon size={18} />
              </div>

              <button
                type="button"
                onClick={() => handleOpenToast(toast)}
                className="flex-1 min-w-0 text-left cursor-pointer"
              >
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${visual.accentBg} ${visual.accentText}`}>
                    <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                    {typeLabel}
                  </span>
                  <span className="text-[10px] font-medium" style={{ color: "var(--text-muted)" }}>
                    Just now
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-bold leading-snug line-clamp-1" style={{ color: "var(--text)" }}>
                  {toast.title}
                </p>
                {toast.body && (
                  <p className="text-xs leading-relaxed line-clamp-2 mt-0.5" style={{ color: "var(--text-muted)" }}>
                    {toast.body}
                  </p>
                )}
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-bold mt-1.5"
                  style={{ color: "var(--primary)" }}
                >
                  <span>{ctaLabel}</span>
                  <ArrowRight size={12} />
                </span>
              </button>

              <div className="flex items-center gap-0.5 -mt-1 -mr-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const next = !soundOn;
                    setSoundOn(next);
                    setNotificationSoundEnabled(next);
                    if (next) playNotificationSound("info", true);
                  }}
                  aria-label={soundOn ? "Mute notification sound" : "Unmute notification sound"}
                  title={soundOn ? "Mute sound" : "Enable sound"}
                  className="min-w-[32px] min-h-[32px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  {soundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
                </button>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.localId)}
                  aria-label="Dismiss floating notification"
                  className="min-w-[32px] min-h-[32px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <X size={15} />
                </button>
              </div>
            </div>
            <ToastCountdownBar durationMs={TOAST_AUTO_DISMISS_MS} />
          </div>
        );
      })}

      {showPushPrompt && (
        <div
          role="region"
          aria-label="Enable push notifications prompt"
          className="pointer-events-auto rounded-2xl border p-3.5 shadow-xl backdrop-blur-md animate-in slide-in-from-top-3 fade-in duration-200"
          style={{
            backgroundColor: "color-mix(in srgb, var(--surface) 97%, transparent)",
            borderColor: "color-mix(in srgb, var(--primary) 35%, var(--border))",
            color: "var(--text)",
          }}
        >
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 mt-0.5"
              style={{ backgroundColor: "var(--primary)" }}
            >
              <BellRing size={17} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs sm:text-sm font-bold leading-snug" style={{ color: "var(--text)" }}>
                {pushState.permission === "granted" ? "Sync OS Push Alerts" : "Enable Live Push Alerts"}
              </p>
              <p className="text-xs leading-snug mt-0.5" style={{ color: "var(--text-muted)" }}>
                Classes, attendance, tests aur fee reminders turant device par paayein.
              </p>
              {(promptError || pushState.error) && (
                <p className="text-[11px] font-semibold text-rose-500 mt-1.5 leading-snug">
                  {promptError || pushState.error}
                </p>
              )}
              <div className="flex items-center gap-2 mt-2.5">
                <button
                  type="button"
                  disabled={pushState.isLoading}
                  onClick={handleEnablePush}
                  className="min-h-[36px] px-3.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: "var(--primary)" }}
                >
                  {pushState.isLoading ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Enabling...</span>
                    </>
                  ) : (
                    <>
                      <Bell size={13} />
                      <span>Allow Alerts</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDismissPushPrompt}
                  className="min-h-[36px] px-3 rounded-xl text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  Later
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismissPushPrompt}
              aria-label="Close push alerts prompt"
              className="min-w-[36px] min-h-[36px] -mt-1 -mr-1 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
