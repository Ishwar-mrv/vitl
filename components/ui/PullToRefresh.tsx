"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, ArrowDown } from "lucide-react";

const THRESHOLD_PX = 64;
const MAX_PULL_PX = 104;

export function PullToRefresh({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const startYRef = useRef(0);
  const startXRef = useRef(0);
  const trackingRef = useRef(false);
  const decidedRef = useRef(false);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isRefreshing || e.touches.length !== 1) return;
    if (typeof window === "undefined" || window.scrollY > 2) return;
    if (document.querySelector('[role="dialog"]')) return;

    const touch = e.touches[0];
    startYRef.current = touch.clientY;
    startXRef.current = touch.clientX;
    trackingRef.current = true;
    decidedRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!trackingRef.current || isRefreshing || e.touches.length !== 1) return;
    if (window.scrollY > 2) {
      trackingRef.current = false;
      setPullDistance(0);
      return;
    }

    const touch = e.touches[0];
    const dy = touch.clientY - startYRef.current;
    const dx = touch.clientX - startXRef.current;

    if (!decidedRef.current) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        trackingRef.current = false;
        return;
      }
      if (dy > 8) {
        decidedRef.current = true;
      } else {
        return;
      }
    }

    if (dy > 0) {
      // Smooth rubber-band damping
      const damped = Math.min(MAX_PULL_PX, Math.round(dy * 0.48));
      setPullDistance(damped);
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (!trackingRef.current) return;
    trackingRef.current = false;

    if (pullDistance >= THRESHOLD_PX && !isRefreshing) {
      setIsRefreshing(true);
      setPullDistance(52);
      try {
        router.refresh();
        window.dispatchEvent(new CustomEvent("vision:pull-refresh"));
      } catch {}
      window.setTimeout(() => {
        setIsRefreshing(false);
        setPullDistance(0);
      }, 650);
    } else {
      setPullDistance(0);
    }
  };

  const readyToRelease = pullDistance >= THRESHOLD_PX;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="relative w-full min-w-0"
    >
      {(pullDistance > 6 || isRefreshing) && (
        <div
          aria-live="polite"
          className="lg:hidden flex items-center justify-center overflow-hidden transition-all duration-150"
          style={{ height: `${pullDistance}px` }}
        >
          <div
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-semibold shadow-sm"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: isRefreshing || readyToRelease ? "var(--primary)" : "var(--text-muted)",
            }}
          >
            {isRefreshing ? (
              <>
                <RefreshCw size={13} className="animate-spin" />
                <span>Refreshing...</span>
              </>
            ) : (
              <>
                <ArrowDown
                  size={13}
                  className={`transition-transform duration-150 ${readyToRelease ? "rotate-180" : ""}`}
                />
                <span>{readyToRelease ? "Release to refresh" : "Pull to refresh"}</span>
              </>
            )}
          </div>
        </div>
      )}
      {children}
    </div>
  );
}
