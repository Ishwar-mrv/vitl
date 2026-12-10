"use client";

import { useState, useEffect, useCallback } from "react";

// Must match vision-admin NEXT_PUBLIC_VAPID_PUBLIC_KEY so push delivery validates across both apps.
const DEFAULT_VAPID_PUBLIC_KEY =
  "BJF3EnDrCGnXJmhkMxu2ovWFVYkGpHdbCy9-79BDlvOx7ettJhb2UhGiGH96CwFga1MOffoX1_Mjehbo_bfXteg";

function getVapidPublicKey(): string {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || DEFAULT_VAPID_PUBLIC_KEY;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function keysMatch(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const view = new Uint8Array(a);
  if (view.length !== b.length) return false;
  for (let i = 0; i < view.length; i++) {
    if (view[i] !== b[i]) return false;
  }
  return true;
}

// Module-level deduplication so mounted layout + pages never fire duplicate subscribe POSTs
let activeSubscribePromise: Promise<boolean> | null = null;
let lastSyncedEndpoint: string | null = null;
let lastSyncedUserId: string | null = null;

async function waitForServiceWorkerReady(
  fallbackRegistration: ServiceWorkerRegistration
): Promise<ServiceWorkerRegistration> {
  if (fallbackRegistration.active) return fallbackRegistration;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<ServiceWorkerRegistration>((resolve) =>
        setTimeout(() => resolve(fallbackRegistration), 4000)
      ),
    ]);
  } catch {
    return fallbackRegistration;
  }
}

export function usePushNotifications(userId: string | null) {
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [hasChecked, setHasChecked] = useState(false);
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);

  const registerAndSubscribe = useCallback(async (forceSync = false): Promise<boolean> => {
    if (process.env.NODE_ENV === "development") {
      if (forceSync) {
        setPushError("Push notifications are enabled automatically in production builds.");
      }
      return false;
    }
    if (!userId || typeof window === "undefined") return false;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      if (forceSync) setPushError("This browser does not support web push notifications.");
      return false;
    }

    const pushPref = localStorage.getItem("vision_pref_push_notif");
    if (pushPref === "false") return false;

    if (activeSubscribePromise && !forceSync) {
      return activeSubscribePromise;
    }

    const run = async (): Promise<boolean> => {
      setIsLoading(true);
      setPushError(null);
      try {
        const reg = await navigator.serviceWorker.register("/sw.js", {
          updateViaCache: "none",
        });
        const readyReg = await waitForServiceWorkerReady(reg);

        const expectedKey = urlBase64ToUint8Array(getVapidPublicKey());
        let sub = await readyReg.pushManager.getSubscription();

        // Rotate stale subscription if VAPID key changed
        if (sub && sub.options?.applicationServerKey && !keysMatch(sub.options.applicationServerKey, expectedKey)) {
          const staleEndpoint = sub.endpoint;
          await sub.unsubscribe().catch(() => {});
          await fetch(
            `/api/notifications?type=push&endpoint=${encodeURIComponent(staleEndpoint)}`,
            { method: "DELETE", credentials: "same-origin" }
          ).catch(() => {});
          sub = null;
          lastSyncedEndpoint = null;
        }

        if (!sub) {
          sub = await readyReg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: expectedKey.buffer as ArrayBuffer,
          });
        }

        setSubscription(sub);

        if (!forceSync && lastSyncedUserId === userId && lastSyncedEndpoint === sub.endpoint) {
          return true;
        }

        const res = await fetch("/api/notifications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ subscription: sub.toJSON() }),
        });

        if (res.ok) {
          lastSyncedUserId = userId;
          lastSyncedEndpoint = sub.endpoint;
          return true;
        }

        const errData = await res.json().catch(() => ({}));
        const message =
          typeof errData?.error === "string" && errData.error.trim()
            ? errData.error
            : "Could not save push subscription on server.";
        setPushError(message);
        console.warn("[Push] Server rejected subscription save:", message);
        return false;
      } catch (error) {
        const message =
          error instanceof Error && error.message
            ? error.message
            : "Failed to enable push notifications.";
        setPushError(message);
        console.error("Failed to subscribe to push notifications:", error);
        return false;
      } finally {
        setIsLoading(false);
        activeSubscribePromise = null;
      }
    };

    const promise = run();
    activeSubscribePromise = promise;
    return promise;
  }, [userId]);

  const unsubscribePush = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return false;

    setIsLoading(true);
    try {
      localStorage.setItem("vision_pref_push_notif", "false");
      const registration = await navigator.serviceWorker.getRegistration("/");
      const sub = await registration?.pushManager?.getSubscription();
      const endpoint = sub?.endpoint;

      if (sub) {
        await sub.unsubscribe().catch(() => {});
      }

      lastSyncedEndpoint = null;
      lastSyncedUserId = null;
      setSubscription(null);
      await fetch(
        endpoint
          ? `/api/notifications?type=push&endpoint=${encodeURIComponent(endpoint)}`
          : "/api/notifications?type=push",
        { method: "DELETE", credentials: "same-origin" }
      );

      window.dispatchEvent(new Event("vision:push-state-changed"));
      return true;
    } catch (error) {
      console.error("Failed to unsubscribe push notifications:", error);
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined" || !("Notification" in window)) return false;

    setIsLoading(true);
    try {
      localStorage.setItem("vision_pref_push_notif", "true");
      const result = await window.Notification.requestPermission();
      setPermission(result);
      window.dispatchEvent(new Event("vision:push-state-changed"));
      if (result === "granted") {
        return await registerAndSubscribe(true);
      }
      return false;
    } catch (error) {
      console.error("Failed to request notification permission:", error);
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [registerAndSubscribe]);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    let cancelled = false;
    const syncPushState = async () => {
      const currentPermission = window.Notification.permission;
      let existingSub: PushSubscription | null = null;
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration("/").catch(() => undefined);
        existingSub = (await reg?.pushManager?.getSubscription().catch(() => null)) ?? null;
      }

      if (!cancelled) {
        setPermission(currentPermission);
        setSubscription(existingSub);
        setHasChecked(true);
      }

      if (
        userId &&
        currentPermission === "granted" &&
        localStorage.getItem("vision_pref_push_notif") !== "false"
      ) {
        if (process.env.NODE_ENV === "development") return;
        await registerAndSubscribe();
      }
    };

    syncPushState();
    window.addEventListener("vision:push-state-changed", syncPushState);
    return () => {
      cancelled = true;
      window.removeEventListener("vision:push-state-changed", syncPushState);
    };
  }, [userId, registerAndSubscribe]);

  return {
    permission,
    hasChecked,
    subscription,
    isSubscribed: Boolean(subscription),
    isLoading,
    error: pushError,
    registerAndSubscribe,
    unsubscribePush,
    requestPermission,
  };
}
