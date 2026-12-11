"use client";

import { useEffect } from "react";

async function warmCorePublicRoute(cache: Cache, targetPath: string): Promise<void> {
  try {
    const response = await fetch(targetPath, { credentials: "same-origin" });
    if (
      response.ok &&
      !response.redirected &&
      response.status === 200 &&
      new URL(response.url).pathname === targetPath
    ) {
      await cache.put(targetPath, response.clone());
    }
  } catch {}
}

export function PWARegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV === "development") return;

    // Remote Kill-switch / Recovery: visit any page with ?sw_reset=1 or call window.__vision_reset_pwa()
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const shouldReset = urlParams.get("sw_reset") === "1" || urlParams.get("kill_sw") === "1";

      const executeReset = async () => {
        console.warn("[PWA] Kill-switch triggered: unregistering workers and clearing all caches...");
        if ("serviceWorker" in navigator) {
          const registrations = await navigator.serviceWorker.getRegistrations();
          for (const r of registrations) {
            await r.unregister();
          }
        }
        if ("caches" in window) {
          const keys = await caches.keys();
          for (const k of keys) {
            await caches.delete(k);
          }
        }
        window.localStorage.clear();
        window.location.href = "/login";
      };

      (window as any).__vision_reset_pwa = executeReset;

      if (shouldReset) {
        executeReset();
        return;
      }
    }

    // Register or reuse service worker immediately and warm pages once active
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      const setupServiceWorker = async () => {
        try {
          const existing = await navigator.serviceWorker.getRegistration("/");
          const registration =
            existing ||
            (await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }));
          (window as any).serviceWorkerRegistration = registration;

          // Trigger immediate update check so newly deployed sw.js is picked up
          registration.update().catch(() => {});

          if (registration.waiting) {
            registration.waiting.postMessage({ type: "SKIP_WAITING" });
          }

          registration.addEventListener("updatefound", () => {
            const newWorker = registration.installing;
            if (newWorker) {
              newWorker.addEventListener("statechange", () => {
                if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
                  newWorker.postMessage({ type: "SKIP_WAITING" });
                }
              });
            }
          });

          // Wait for active SW, then cache current page + essential public screens (/, /login, /offline)
          await navigator.serviceWorker.ready;

          if ("caches" in window && navigator.onLine) {
            const currentPath = window.location.pathname || "/";
            const cache = await caches.open("app-pages");
            const alreadyCached = await cache.match(currentPath, { ignoreSearch: true });
            if (!alreadyCached) {
              await warmCorePublicRoute(cache, currentPath);
            }

            // Ensure /, /login, and /offline shells are always cached so splash & login render completely offline
            const essentialPublicRoutes = ["/", "/login", "/offline"];
            for (const route of essentialPublicRoutes) {
              if (route === currentPath) continue;
              const exists = await cache.match(route, { ignoreSearch: true });
              if (!exists) {
                await warmCorePublicRoute(cache, route);
              }
            }

            // Warm RSC shell payloads for /, /login, and /offline via SW next-rsc-core rule
            const rscCoreCache = await caches.open("next-rsc-core");
            for (const route of essentialPublicRoutes) {
              const rscExists = await rscCoreCache.match(route, { ignoreSearch: true });
              if (!rscExists) {
                fetch(`${route}?_rsc=pwa`, {
                  headers: { RSC: "1" },
                  credentials: "same-origin",
                }).catch(() => {});
              }
            }

            // When inside the authenticated app shell, warm all UI route shells + JS chunks in idle time
            // (excludes /api/* database content; warmCorePublicRoute ignores redirects if unauthenticated)
            const appShellRoutes = [
              "/dashboard",
              "/courses",
              "/curriculum",
              "/attendance",
              "/calendar",
              "/tests",
              "/assignments",
              "/materials",
              "/fees",
              "/certificates",
              "/notifications",
              "/profile",
              "/settings",
            ];

            if (currentPath !== "/login" && currentPath !== "/offline") {
              const warmFullAppShell = async () => {
                for (const route of appShellRoutes) {
                  if (!navigator.onLine) break;
                  if (route !== currentPath) {
                    const htmlExists = await cache.match(route, { ignoreSearch: true });
                    if (!htmlExists) {
                      await warmCorePublicRoute(cache, route);
                    }
                  }
                  const rscExists = await rscCoreCache.match(route, { ignoreSearch: true });
                  if (!rscExists) {
                    await fetch(`${route}?_rsc=pwa`, {
                      headers: { RSC: "1" },
                      credentials: "same-origin",
                    }).catch(() => {});
                  }
                }
              };

              if ("requestIdleCallback" in window) {
                (window as any).requestIdleCallback(() => void warmFullAppShell(), { timeout: 2500 });
              } else {
                setTimeout(() => void warmFullAppShell(), 600);
              }
            }
          }
        } catch (err) {
          console.log("Service Worker registration failed: ", err);
        }
      };

      setupServiceWorker();
    }

    // Check for Service Worker updates whenever app is brought to foreground
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && "serviceWorker" in navigator) {
        navigator.serviceWorker.getRegistration().then((reg) => {
          reg?.update().catch(() => { });
        });
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const handleOnline = () => {
      // Broadcast online event so components can revalidate
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("vision_online_reconnected"));
      }
    };
    window.addEventListener("online", handleOnline);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  // Completely removed the "Naya Update Available!" banner UI
  return null;
}
