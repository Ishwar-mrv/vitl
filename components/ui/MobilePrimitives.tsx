"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, AlertCircle, X } from "lucide-react";

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
}

/**
 * Consistent mobile-first page header with 44x44px back button and clear screen title.
 */
export function ScreenHeader({
  title,
  subtitle,
  backHref = "/dashboard",
  backLabel = "Back",
  onBack,
  rightSlot,
}: ScreenHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-2 pb-1">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label={backLabel}
            className="min-w-[44px] min-h-[44px] -ml-2 px-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 active:bg-slate-200 transition-colors flex items-center justify-center shrink-0 cursor-pointer touch-manipulation"
          >
            <ArrowLeft size={20} />
          </button>
        ) : (
          <Link
            href={backHref}
            aria-label={backLabel}
            className="min-w-[44px] min-h-[44px] -ml-2 px-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 active:bg-slate-200 transition-colors flex items-center justify-center shrink-0 touch-manipulation"
          >
            <ArrowLeft size={20} />
          </Link>
        )}

        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight line-clamp-2 leading-snug">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-slate-600 font-medium mt-0.5 line-clamp-1">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {rightSlot && <div className="shrink-0 flex items-center gap-2">{rightSlot}</div>}
    </div>
  );
}

interface ProgressBarProps {
  value: number;
  label?: string;
  rightLabel?: string;
  barClassName?: string;
  trackClassName?: string;
}

/**
 * Standardized 8px height progress bar with label & units below the bar.
 */
export function ProgressBar({
  value,
  label,
  rightLabel,
  barClassName,
  trackClassName,
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(value || 0)));

  return (
    <div className="w-full space-y-1.5">
      <div
        className={`w-full h-2 rounded-full overflow-hidden ${trackClassName || ""}`}
        style={!trackClassName ? { backgroundColor: "var(--surface-2)" } : undefined}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-all duration-200 ${barClassName || ""}`}
          style={{
            width: `${clamped}%`,
            ...(!barClassName ? { backgroundColor: "var(--primary)" } : undefined),
          }}
        />
      </div>
      {(label || rightLabel) && (
        <div
          className="flex items-center justify-between gap-2 text-xs font-medium"
          style={{ color: "var(--text-muted)" }}
        >
          <span className="truncate">{label}</span>
          <span
            className="font-semibold shrink-0 tabular-nums"
            style={{ color: "var(--text)" }}
          >
            {rightLabel ?? `${clamped}%`}
          </span>
        </div>
      )}
    </div>
  );
}

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}

/**
 * Standardized empty state with friendly text and a single clear action button.
 */
export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 text-center space-y-3 shadow-2xs">
      <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200/70 text-slate-500 flex items-center justify-center mx-auto">
        {icon}
      </div>
      <div className="space-y-1 max-w-sm mx-auto">
        <h3 className="text-sm sm:text-base font-bold text-slate-900">{title}</h3>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{description}</p>
      </div>
      {actionLabel && (actionHref || onAction) && (
        <div className="pt-1">
          {actionHref ? (
            <Link
              href={actionHref}
              className="btn-app-primary inline-flex items-center justify-center gap-2 text-sm"
            >
              {actionLabel}
            </Link>
          ) : (
            <button
              type="button"
              onClick={onAction}
              className="btn-app-primary inline-flex items-center justify-center gap-2 text-sm cursor-pointer"
            >
              {actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface InlineFeedbackProps {
  message: string | null;
  type?: "success" | "error" | "info";
  onDismiss?: () => void;
}

/**
 * Accessible inline/toast feedback banner (replaces browser alert()).
 */
export function InlineFeedback({
  message,
  type = "success",
  onDismiss,
}: InlineFeedbackProps) {
  if (!message) return null;

  const styles =
    type === "error"
      ? "bg-rose-50 border-rose-200 text-rose-800"
      : type === "info"
        ? "bg-blue-50 border-blue-200 text-blue-800"
        : "bg-emerald-50 border-emerald-200 text-emerald-800";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 shadow-2xs ${styles}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {type === "error" ? (
          <AlertCircle size={16} className="shrink-0" />
        ) : (
          <CheckCircle2 size={16} className="shrink-0" />
        )}
        <span className="break-words">{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-black/5 shrink-0 cursor-pointer"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}

/**
 * Shared responsive skeleton placeholder for dashboard sub-pages during navigation.
 */
export function PageLoadingSkeleton() {
  return (
    <div className="space-y-4 skeleton-wave" aria-busy="true" aria-label="Loading screen">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-slate-200 shrink-0" />
        <div className="space-y-2 flex-1">
          <div className="h-5 w-44 bg-slate-200 rounded-lg" />
          <div className="h-3.5 w-32 bg-slate-100 rounded-md" />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-[var(--surface)] rounded-[14px] border border-[var(--border)] p-3.5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-5 w-12 bg-slate-200 rounded" />
              <div className="h-3 w-16 bg-slate-100 rounded" />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-[var(--surface)] rounded-[14px] border border-[var(--border)] p-4 space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 shrink-0" />
              <div className="space-y-2 flex-1">
                <div className="h-4 w-3/4 bg-slate-200 rounded" />
                <div className="h-3 w-1/2 bg-slate-100 rounded" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}

/**
 * Accessible mobile-first Bottom Sheet with swipe-down-to-dismiss, Escape key,
 * backdrop click, body scroll lock, and safe-area bottom padding.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: BottomSheetProps) {
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const startYRef = useRef(0);
  const draggingRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      setDragOffset(0);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={title || "Bottom sheet"}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden animate-in slide-in-from-bottom-6 duration-200 pb-[max(1rem,env(safe-area-inset-bottom))]"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          color: "var(--text)",
          transform: dragOffset > 0 ? `translateY(${dragOffset}px)` : undefined,
          transition: isDragging ? "none" : "transform 180ms ease-out",
        }}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => {
          if (e.touches.length !== 1) return;
          startYRef.current = e.touches[0].clientY;
          draggingRef.current = true;
          setIsDragging(true);
        }}
        onTouchMove={(e) => {
          if (!draggingRef.current || e.touches.length !== 1) return;
          const dy = e.touches[0].clientY - startYRef.current;
          if (dy > 0) setDragOffset(dy);
        }}
        onTouchEnd={() => {
          draggingRef.current = false;
          setIsDragging(false);
          if (dragOffset > 90) {
            setDragOffset(0);
            onClose();
          } else {
            setDragOffset(0);
          }
        }}
      >
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
        </div>

        {(title || subtitle) && (
          <div
            className="px-5 py-3 border-b flex items-center justify-between gap-3"
            style={{ borderColor: "var(--border)" }}
          >
            <div className="min-w-0">
              {title && (
                <h3 className="text-sm sm:text-base font-bold truncate" style={{ color: "var(--text)" }}>
                  {title}
                </h3>
              )}
              {subtitle && (
                <p className="text-xs truncate mt-0.5" style={{ color: "var(--text-muted)" }}>
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              <X size={18} />
            </button>
          </div>
        )}

        <div className="max-h-[75vh] overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
