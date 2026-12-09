"use client";

import { useState, useMemo, memo } from "react";
import { 
  Bell, 
  Info, 
  CheckCircle, 
  AlertTriangle, 
  AlertCircle,
  Clock, 
  Check, 
  Trash2, 
  MailOpen, 
  Loader2,
  CheckCheck
} from "lucide-react";
import { ScreenHeader, EmptyState, InlineFeedback } from "@/components/ui/MobilePrimitives";
import { formatTime12h, formatRelativeDate, formatTitleCase } from "@/lib/ui-helpers";

interface UserNotification {
  id: string;
  is_read: boolean;
  created_at: string;
  notifications?: any;
}

export default function StudentNotificationsClient({
  initialData = [],
}: {
  initialData: any[];
  studentId?: string;
}) {
  const [notifications, setNotifications] = useState<UserNotification[]>(initialData);
  const [loading, setLoading] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const markAsRead = async (id: string) => {
    setLoading(id);
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });

      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
        );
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
    setLoading(id);
    try {
      const res = await fetch(`/api/notifications?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });

      if (res.ok) {
        setNotifications((prev) => prev.filter((n) => n.id !== id));
        setConfirmDeleteId(null);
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

  const NOTIF_STYLES: Record<string, { color: string; bg: string; icon: any; border: string }> = {
    info: { color: "text-blue-600", bg: "bg-blue-50", icon: Info, border: "border-blue-100" },
    success: { color: "text-emerald-600", bg: "bg-emerald-50", icon: CheckCircle, border: "border-emerald-100" },
    warning: { color: "text-amber-600", bg: "bg-amber-50", icon: AlertTriangle, border: "border-amber-100" },
    alert: { color: "text-rose-600", bg: "bg-rose-50", icon: AlertCircle, border: "border-rose-100" },
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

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
          All ({notifications.length})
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
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden divide-y divide-slate-100">
          {filteredNotifications.map((un) => {
            const notif = Array.isArray(un.notifications) ? un.notifications[0] : un.notifications;
            const notifType = (notif?.type || "info").toLowerCase();
            const style = NOTIF_STYLES[notifType] || NOTIF_STYLES.info;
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
                      <span
                        className={`text-xs font-bold ${style.color}`}
                      >
                        {formatTitleCase(notif?.type || "Info")}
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
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
