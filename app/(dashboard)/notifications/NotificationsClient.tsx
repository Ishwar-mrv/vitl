"use client";

import { useState, useMemo, useEffect, type ComponentType } from "react";
import Link from "next/link";
import {
  Bell,
  BellRing,
  Info,
  CheckCircle,
  AlertTriangle,
  AlertCircle,
  Check,
  Trash2,
  MailOpen,
  Loader2,
  CheckCheck,
  FileText,
  BookOpen,
  Calendar,
  CreditCard,
  Award,
  ArrowRight,
  ChevronDown,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { ScreenHeader, EmptyState, InlineFeedback } from "@/components/ui/MobilePrimitives";
import { formatTime12h, formatRelativeDate, formatTitleCase } from "@/lib/ui-helpers";
import { usePushNotifications } from "@/hooks/usePushNotifications";

interface NotificationRecord {
  title?: string | null;
  message?: string | null;
  type?: string | null;
}

interface UserNotification {
  id: string;
  is_read: boolean;
  created_at: string;
  notifications?: NotificationRecord | NotificationRecord[] | null;
}

interface NotifVisualConfig {
  label: string;
  color: string;
  bg: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  border: string;
  href?: string;
  cta?: string;
}

const NOTIF_STYLES: Record<string, NotifVisualConfig> = {
  info: {
    label: "Info",
    color: "text-blue-600",
    bg: "bg-blue-50",
    icon: Info,
    border: "border-blue-100",
  },
  success: {
    label: "Success",
    color: "text-emerald-600",
    bg: "bg-emerald-50",
    icon: CheckCircle,
    border: "border-emerald-100",
  },
  warning: {
    label: "Warning",
    color: "text-amber-600",
    bg: "bg-amber-50",
    icon: AlertTriangle,
    border: "border-amber-100",
  },
  alert: {
    label: "Urgent",
    color: "text-rose-600",
    bg: "bg-rose-50",
    icon: AlertCircle,
    border: "border-rose-100",
  },
  test: {
    label: "Test",
    color: "text-indigo-600",
    bg: "bg-indigo-50",
    icon: FileText,
    border: "border-indigo-100",
    href: "/tests",
    cta: "Open Tests",
  },
  assignment: {
    label: "Assignment",
    color: "text-violet-600",
    bg: "bg-violet-50",
    icon: FileText,
    border: "border-violet-100",
    href: "/assignments",
    cta: "Open Assignments",
  },
  assignment_graded: {
    label: "Graded",
    color: "text-emerald-600",
    bg: "bg-emerald-50",
    icon: Award,
    border: "border-emerald-100",
    href: "/assignments",
    cta: "View Grade",
  },
  material: {
    label: "Study Material",
    color: "text-sky-600",
    bg: "bg-sky-50",
    icon: BookOpen,
    border: "border-sky-100",
    href: "/materials",
    cta: "Open Materials",
  },
  schedule: {
    label: "Schedule",
    color: "text-amber-600",
    bg: "bg-amber-50",
    icon: Calendar,
    border: "border-amber-100",
    href: "/calendar",
    cta: "Open Calendar",
  },
  fee_payment: {
    label: "Fee Receipt",
    color: "text-emerald-600",
    bg: "bg-emerald-50",
    icon: CreditCard,
    border: "border-emerald-100",
    href: "/fees",
    cta: "View Fees",
  },
  fee_reminder: {
    label: "Fee Reminder",
    color: "text-rose-600",
    bg: "bg-rose-50",
    icon: CreditCard,
    border: "border-rose-100",
    href: "/fees",
    cta: "View Fees",
  },
  attendance: {
    label: "Attendance",
    color: "text-teal-600",
    bg: "bg-teal-50",
    icon: CheckCircle2,
    border: "border-teal-100",
    href: "/attendance",
    cta: "View Attendance",
  },
  attendance_reminder: {
    label: "Attendance Alert",
    color: "text-amber-600",
    bg: "bg-amber-50",
    icon: Clock,
    border: "border-amber-100",
    href: "/attendance",
    cta: "Open Attendance",
  },
  course_progress: {
    label: "Pending Class",
    color: "text-blue-600",
    bg: "bg-blue-50",
    icon: BookOpen,
    border: "border-blue-100",
    href: "/curriculum",
    cta: "Continue Classes",
  },
};

function notifyBadgeSync(unreadCount?: number) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("vision:notifications-updated", {
      detail: typeof unreadCount === "number" ? { unreadCount } : undefined,
    })
  );
}

export default function StudentNotificationsClient({
  initialData = [],
  initialTotal,
  initialUnreadCount,
  hasMoreInitial = false,
  studentId,
}: {
  initialData: UserNotification[];
  initialTotal?: number;
  initialUnreadCount?: number;
  hasMoreInitial?: boolean;
  studentId?: string;
}) {
  const [notifications, setNotifications] = useState<UserNotification[]>(initialData);
  const [totalCount, setTotalCount] = useState<number>(initialTotal ?? initialData.length);
  const [serverUnreadCount, setServerUnreadCount] = useState<number | null>(
    typeof initialUnreadCount === "number" ? initialUnreadCount : null
  );
  const [hasMore, setHasMore] = useState<boolean>(hasMoreInitial);
  const [loading, setLoading] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const {
    permission,
    hasChecked,
    isSubscribed,
    isLoading: isPushBusy,
    error: pushError,
    requestPermission,
    sendTestPush,
  } = usePushNotifications(studentId ?? null);

  const [isTestingPush, setIsTestingPush] = useState(false);

  const handleTestPush = async () => {
    setIsTestingPush(true);
    try {
      const result = await sendTestPush();
      setFeedback({
        type: result.ok ? "success" : "error",
        message: result.message,
      });
    } finally {
      setIsTestingPush(false);
    }
  };

  const handleEnablePush = async () => {
    const ok = await requestPermission();
    if (ok) {
      setFeedback({ type: "success", message: "Push notifications enabled on this device!" });
    } else if (typeof window !== "undefined" && "Notification" in window && window.Notification.permission === "denied") {
      setFeedback({
        type: "error",
        message: "Notifications are blocked in your browser settings. Please allow notifications for this site.",
      });
    } else {
      setFeedback({
        type: "error",
        message: pushError || "Could not enable push notifications on this device.",
      });
    }
  };

  // Sync badge with initial SSR unread count
  useEffect(() => {
    if (typeof initialUnreadCount === "number") {
      notifyBadgeSync(initialUnreadCount);
    }
  }, [initialUnreadCount]);

  // Listen for foreground push arrivals and append latest items cleanly
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    const handleSwPush = async (event: MessageEvent) => {
      if (event.data?.type !== "VISION_PUSH_RECEIVED") return;
      try {
        const res = await fetch("/api/notifications?limit=20&offset=0", {
          credentials: "same-origin",
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.notifications)) {
            setNotifications(data.notifications);
            if (typeof data.total === "number") setTotalCount(data.total);
            if (typeof data.unreadCount === "number") {
              setServerUnreadCount(data.unreadCount);
              notifyBadgeSync(data.unreadCount);
            }
            if (typeof data.hasMore === "boolean") setHasMore(data.hasMore);
          }
        }
      } catch {}
    };
    navigator.serviceWorker.addEventListener("message", handleSwPush);
    return () => navigator.serviceWorker.removeEventListener("message", handleSwPush);
  }, []);

  const unreadCount = useMemo(() => {
    if (serverUnreadCount !== null) return serverUnreadCount;
    return notifications.filter((n) => !n.is_read).length;
  }, [notifications, serverUnreadCount]);

  const markAsRead = async (id: string) => {
    setLoading(id);
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
        keepalive: true,
      });

      if (res.ok) {
        const payload = await res.json().catch(() => ({}));
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
        );
        const nextUnread =
          typeof payload.unreadCount === "number"
            ? payload.unreadCount
            : Math.max(0, unreadCount - 1);
        setServerUnreadCount(nextUnread);
        notifyBadgeSync(nextUnread);
      } else {
        setFeedback({ type: "error", message: "Could not mark notification as read. Please try again." });
      }
    } catch {
      setFeedback({ type: "error", message: "Could not mark notification as read. Please try again." });
    } finally {
      setLoading(null);
    }
  };

  const deleteNotification = async (id: string) => {
    const targetRow = notifications.find((n) => n.id === id);
    setLoading(id);
    try {
      const res = await fetch(`/api/notifications?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });

      if (res.ok) {
        const payload = await res.json().catch(() => ({}));
        setNotifications((prev) => prev.filter((n) => n.id !== id));
        setTotalCount((prev) => Math.max(0, prev - 1));
        setConfirmDeleteId(null);
        const nextUnread =
          typeof payload.unreadCount === "number"
            ? payload.unreadCount
            : targetRow && !targetRow.is_read
              ? Math.max(0, unreadCount - 1)
              : unreadCount;
        setServerUnreadCount(nextUnread);
        notifyBadgeSync(nextUnread);
        setFeedback({ type: "success", message: "Notification removed." });
      } else {
        setFeedback({ type: "error", message: "Failed to remove notification." });
      }
    } catch {
      setFeedback({ type: "error", message: "Failed to remove notification." });
    } finally {
      setLoading(null);
    }
  };

  const markAllRead = async () => {
    setLoading("all");
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });

      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
        setServerUnreadCount(0);
        notifyBadgeSync(0);
        setFeedback({ type: "success", message: "All notifications marked as read." });
      } else {
        setFeedback({ type: "error", message: "Could not update notifications." });
      }
    } catch {
      setFeedback({ type: "error", message: "Could not update notifications." });
    } finally {
      setLoading(null);
    }
  };

  const loadMore = async () => {
    if (isLoadingMore || !hasMore) return;
    setIsLoadingMore(true);
    try {
      const res = await fetch(
        `/api/notifications?limit=50&offset=${notifications.length}`,
        { credentials: "same-origin" }
      );
      if (res.ok) {
        const data = await res.json();
        const incoming: UserNotification[] = Array.isArray(data.notifications)
          ? data.notifications
          : [];
        setNotifications((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          return [...prev, ...incoming.filter((item) => !existingIds.has(item.id))];
        });
        if (typeof data.total === "number") setTotalCount(data.total);
        if (typeof data.hasMore === "boolean") setHasMore(data.hasMore);
        if (typeof data.unreadCount === "number") {
          setServerUnreadCount(data.unreadCount);
          notifyBadgeSync(data.unreadCount);
        }
      }
    } catch {
      setFeedback({ type: "error", message: "Could not load older notifications." });
    } finally {
      setIsLoadingMore(false);
    }
  };

  const filteredNotifications = useMemo(() => {
    if (filter === "unread") {
      return notifications.filter((n) => !n.is_read);
    }
    return notifications;
  }, [notifications, filter]);

  const formatTimestamp = (dateString: string) => {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    const hours = `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;
    return `${formatRelativeDate(d)} • ${formatTime12h(hours)}`;
  };

  return (
    <div className="space-y-4">
      <ScreenHeader
        title="Notifications"
        backHref="/dashboard"
        rightSlot={
          unreadCount > 0 ? (
            <button
              type="button"
              onClick={markAllRead}
              disabled={loading === "all"}
              aria-label="Mark all notifications as read"
              className="btn-app-secondary px-3 text-xs border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 shrink-0"
            >
              {loading === "all" ? (
                <Loader2 className="animate-spin" size={14} />
              ) : (
                <CheckCheck size={14} />
              )}
              <span>Mark all read</span>
            </button>
          ) : undefined
        }
      />

      {feedback && (
        <InlineFeedback
          type={feedback.type}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* User-gesture Web Push Opt-In Banner */}
      {hasChecked && (permission === "default" || (permission === "granted" && !isSubscribed)) && (
        <div className="bg-blue-50/80 border border-blue-200/80 rounded-2xl p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <BellRing size={17} />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-slate-900">
                Enable Instant Push Alerts
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Get instant alerts on this device for class schedules, new tests, and fee notices.
              </p>
              {pushError && (
                <p className="text-xs font-semibold text-rose-600 mt-1">{pushError}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={isPushBusy}
            onClick={handleEnablePush}
            className="btn-app-primary px-4 text-xs shrink-0 self-start sm:self-center cursor-pointer"
          >
            {isPushBusy ? "Enabling..." : "Enable Alerts"}
          </button>
        </div>
      )}

      {hasChecked && permission === "denied" && (
        <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-3.5 sm:px-4 flex items-start gap-3">
          <AlertTriangle size={17} className="text-amber-600 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-900">
            Push alerts are blocked in your browser settings. Tap the lock icon next to the address bar and allow Notifications to receive class and fee alerts.
          </p>
        </div>
      )}

      {hasChecked && permission === "granted" && isSubscribed && (
        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle size={17} className="text-emerald-600 shrink-0" />
            <p className="text-xs text-emerald-900 font-medium">
              OS Push Alerts synced on this device. Test karein ki notification bar me popup aa raha hai ya nahi.
            </p>
          </div>
          <button
            type="button"
            disabled={isTestingPush}
            onClick={handleTestPush}
            className="btn-app-secondary px-3.5 text-xs border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-100/60 shrink-0 self-start sm:self-center cursor-pointer"
          >
            {isTestingPush ? "Sending Test..." : "Test Notification Bar"}
          </button>
        </div>
      )}

      {/* Filter Strip */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`min-h-[44px] px-4 rounded-xl text-xs font-bold transition-colors touch-manipulation flex items-center justify-center cursor-pointer ${
            filter === "all"
              ? "bg-slate-900 text-white shadow-2xs"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200/70"
          }`}
        >
          All ({totalCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter("unread")}
          className={`min-h-[44px] px-4 rounded-xl text-xs font-bold transition-colors touch-manipulation flex items-center justify-center cursor-pointer ${
            filter === "unread"
              ? "bg-indigo-600 text-white shadow-2xs"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200/70"
          }`}
        >
          Unread ({unreadCount})
        </button>
      </div>

      {/* Notification List */}
      {filteredNotifications.length === 0 ? (
        <EmptyState
          icon={<Bell size={24} className="text-indigo-600" />}
          title={filter === "unread" ? "No unread notifications" : "Inbox is empty"}
          description={filter === "unread"
            ? "You are all caught up! Switch to all notifications to view older messages."
            : "We'll notify you here when new announcements or schedule updates arrive."}
          actionLabel={filter === "unread" ? "Show all notifications" : "Back to dashboard"}
          actionHref={filter === "unread" ? undefined : "/dashboard"}
          onAction={filter === "unread" ? () => setFilter("all") : undefined}
        />
      ) : (
        <div className="space-y-3">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden divide-y divide-slate-100">
            {filteredNotifications.map((un) => {
              const notif = Array.isArray(un.notifications) ? un.notifications[0] : un.notifications;
              const notifType = String(notif?.type || "info").toLowerCase();
              const style = NOTIF_STYLES[notifType] || NOTIF_STYLES.info;
              const typeLabel = NOTIF_STYLES[notifType]?.label
                || formatTitleCase(String(notif?.type || "Info").replace(/_/g, " "));
              const Icon = style.icon;
              const isLoading = loading === un.id;
              const isConfirmingDelete = confirmDeleteId === un.id;

              return (
                <div
                  key={un.id}
                  className={`p-3.5 sm:px-4 sm:py-4 flex items-start gap-3 transition-colors ${
                    !un.is_read
                      ? "bg-indigo-50/25 hover:bg-indigo-50/40"
                      : "hover:bg-slate-50/70"
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl ${style.bg} ${style.color} border ${style.border} flex items-center justify-center shrink-0 mt-0.5`}
                  >
                    <Icon size={16} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap pt-1">
                        <span className={`text-xs font-bold ${style.color}`}>
                          {typeLabel}
                        </span>
                        {!un.is_read && (
                          <span className="w-2 h-2 rounded-full bg-indigo-600 inline-block shrink-0" />
                        )}
                        <span className="text-xs text-slate-600 font-medium">
                          • {formatTimestamp(un.created_at)}
                        </span>
                      </div>

                      {/* Quick Actions (>= 44px tap targets) */}
                      <div className="flex items-center gap-1 shrink-0">
                        {!un.is_read ? (
                          <button
                            type="button"
                            onClick={() => markAsRead(un.id)}
                            disabled={isLoading}
                            title="Mark as read"
                            aria-label="Mark notification as read"
                            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:text-indigo-600 hover:bg-indigo-100/70 transition-colors flex items-center justify-center touch-manipulation cursor-pointer"
                          >
                            {isLoading ? (
                              <Loader2 size={15} className="animate-spin text-indigo-600" />
                            ) : (
                              <Check size={16} />
                            )}
                          </button>
                        ) : (
                          <span
                            title="Read"
                            className="text-slate-400 min-h-[44px] min-w-[44px] flex items-center justify-center"
                          >
                            <MailOpen size={15} />
                          </span>
                        )}

                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => deleteNotification(un.id)}
                              disabled={isLoading}
                              className="min-h-[44px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                            >
                              Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[44px] px-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(un.id)}
                            disabled={isLoading}
                            title="Delete notification"
                            aria-label="Delete notification"
                            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors flex items-center justify-center touch-manipulation cursor-pointer"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>

                    <h3
                      className={`text-sm font-bold mt-1 line-clamp-2 ${
                        !un.is_read ? "text-slate-900" : "text-slate-700"
                      }`}
                    >
                      {formatTitleCase(notif?.title || "Notification")}
                    </h3>

                    <p className="text-sm text-slate-600 font-normal leading-relaxed mt-1 break-words">
                      {notif?.message}
                    </p>

                    {style.href && (
                      <div className="mt-2.5">
                        <Link
                          href={style.href}
                          prefetch={false}
                          onClick={() => {
                            if (!un.is_read) {
                              markAsRead(un.id);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-700 hover:underline"
                        >
                          <span>{style.cta || "View Details"}</span>
                          <ArrowRight size={13} />
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={loadMore}
                disabled={isLoadingMore}
                className="btn-app-secondary px-5 text-xs gap-1.5 cursor-pointer"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Loading older notifications...</span>
                  </>
                ) : (
                  <>
                    <ChevronDown size={14} />
                    <span>Load older notifications</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
