import { db } from './db';
import { CacheManager } from './cache-manager';

export const OFFLINE_KEYS = {
  PROFILE: 'vl_offline_profile',
  DASHBOARD: 'vl_offline_dashboard',
  ATTENDANCE: 'vl_offline_attendance',
  FEES: 'vl_offline_fees',
  COURSES: 'vl_offline_courses',
  TESTS: 'vl_offline_tests',
  CURRICULUM_PREFIX: 'vl_offline_curriculum_',
  UNIT_CHAPTERS_PREFIX: 'vl_v4_unit_chapters_',
  CHAPTER_LESSONS_PREFIX: 'vl_v2_chapter_lessons_',
  COURSE_TAB_PREFIX: 'vl_course_tab_',
} as const;

/**
 * Synchronous write to LocalStorage with async backup to Dexie (IndexedDB)
 */
export function saveOfflineData(key: string, data: any): void {
  if (typeof window === 'undefined' || !data) return;

  // 1. Fast synchronous write to localStorage for instant hydration
  try {
    const serialized = JSON.stringify({
      data,
      timestamp: Date.now(),
    });
    window.localStorage.setItem(key, serialized);
  } catch (err) {
    // Handle QuotaExceededError or private browsing
    console.warn(`[OfflineStore] localStorage write failed for ${key}:`, err);
  }

  // 2. Durable asynchronous backup to Dexie IndexedDB
  try {
    db.metadata.put({
      key,
      value: {
        data,
        timestamp: Date.now(),
      },
    }).catch((dbErr) => {
      console.warn(`[OfflineStore] Dexie write failed for ${key}:`, dbErr);
    });
  } catch (err) {
    // Ignore Dexie errors if DB is closing/unsupported
  }
}

/**
 * Synchronous read from LocalStorage (0ms latency, zero render flicker)
 */
export function getOfflineData<T>(key: string, fallback: T | null = null): T | null {
  if (typeof window === 'undefined') return fallback;

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return (parsed?.data as T) ?? fallback;
  } catch (err) {
    console.warn(`[OfflineStore] localStorage read failed for ${key}:`, err);
    return fallback;
  }
}

/**
 * Asynchronous read: checks LocalStorage first, then falls back to Dexie IndexedDB
 */
export async function getOfflineDataAsync<T>(key: string, fallback: T | null = null): Promise<T | null> {
  // Check localStorage first
  const syncData = getOfflineData<T>(key, null);
  if (syncData !== null) return syncData;

  // Fallback to IndexedDB
  if (typeof window === 'undefined') return fallback;

  try {
    const entry = await db.metadata.get(key);
    if (entry && entry.value && entry.value.data) {
      // Re-populate localStorage for faster subsequent reads
      try {
        window.localStorage.setItem(key, JSON.stringify(entry.value));
      } catch {}
      return entry.value.data as T;
    }
  } catch (err) {
    console.warn(`[OfflineStore] Dexie read failed for ${key}:`, err);
  }

  return fallback;
}

/**
 * Returns true if the browser currently reports online
 */
export function isOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

/**
 * Granular Dexie-only cache helpers (avoids bloating localStorage with chapter/lesson payloads)
 */
export async function saveDexieCache(key: string, data: any): Promise<void> {
  if (typeof window === 'undefined' || data === undefined || data === null) return;
  try {
    await db.metadata.put({
      key,
      value: {
        data,
        timestamp: Date.now(),
      },
    });
  } catch (err) {
    console.warn(`[OfflineStore] Dexie cache write failed for ${key}:`, err);
  }
}

export async function getDexieCache<T>(key: string): Promise<{ data: T; timestamp: number } | null> {
  if (typeof window === 'undefined') return null;
  try {
    const entry = await db.metadata.get(key);
    if (entry?.value && entry.value.data !== undefined) {
      return {
        data: entry.value.data as T,
        timestamp: typeof entry.value.timestamp === 'number' ? entry.value.timestamp : 0,
      };
    }
  } catch (err) {
    console.warn(`[OfflineStore] Dexie cache read failed for ${key}:`, err);
  }
  return null;
}

/**
 * Saves an individual full lesson payload (notes_content, content_url, related resources) in Dexie
 */
export async function saveCachedLesson(lesson: any): Promise<void> {
  if (typeof window === 'undefined' || !lesson?.id) return;
  try {
    await db.lessons.put({
      ...lesson,
      id: lesson.id,
      module_id: lesson.module_id || '',
      order_index: typeof lesson.order_index === 'number' ? lesson.order_index : 0,
      last_fetched: Date.now(),
    });
  } catch (err) {
    console.warn(`[OfflineStore] Failed to cache lesson ${lesson.id}:`, err);
  }
}

/**
 * Reads an individual full lesson payload from Dexie
 */
export async function getCachedLesson(lessonId: string): Promise<any | null> {
  if (typeof window === 'undefined' || !lessonId) return null;
  try {
    const entry = await db.lessons.get(lessonId);
    return entry || null;
  } catch (err) {
    console.warn(`[OfflineStore] Failed to read cached lesson ${lessonId}:`, err);
    return null;
  }
}

const PRESERVED_PUBLIC_PATHS = new Set(["/", "/login", "/offline"]);

/**
 * Purges user-specific dynamic HTML and data caches while keeping public/auth shells
 * (/, /login, /offline) so splash and login screens remain available offline.
 */
async function clearAuthenticatedPageCaches(): Promise<void> {
  if (!("caches" in window)) return;

  try {
    await Promise.allSettled([
      caches.delete("next-rsc-payloads"),
      caches.delete("api-responses"),
    ]);

    for (const cacheName of ["app-pages", "next-rsc-core"]) {
      const cache = await caches.open(cacheName);
      const keys = await cache.keys();
      await Promise.all(
        keys.map((req) => {
          try {
            const path = new URL(req.url).pathname;
            if (PRESERVED_PUBLIC_PATHS.has(path)) {
              return Promise.resolve(false);
            }
          } catch {}
          return cache.delete(req);
        })
      );
    }
  } catch (err) {
    console.warn("[OfflineStore] Failed to clear dynamic caches on logout:", err);
  }
}

/**
 * Completely purges all student-specific data from LocalStorage, Dexie IndexedDB,
 * and dynamic Workbox CacheStorage caches upon logout to prevent cross-student
 * data leakage on shared devices.
 */
export async function clearAllOfflineData(): Promise<void> {
  if (typeof window === 'undefined') return;

  // 1. Clear student-specific localStorage keys
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (
        key &&
        (key.startsWith('vl_offline_') ||
          key.startsWith('vision_') ||
          key.startsWith('supabase.'))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch (err) {
    console.warn('[OfflineStore] Failed to clear localStorage on logout:', err);
  }

  // 2. Clear Dexie IndexedDB user tables
  try {
    await Promise.allSettled([
      db.courses.clear(),
      db.lessons.clear(),
      db.metadata.clear(),
      db.progress.clear(),
      db.notes.clear(),
      db.quizzes.clear(),
      db.sync_queue.clear(),
    ]);
  } catch (err) {
    console.warn('[OfflineStore] Failed to clear IndexedDB tables:', err);
  }

  // 3. Purge dynamic user HTML and data caches (keep static assets, fonts, /, /login, and /offline)
  await clearAuthenticatedPageCaches();
}

/**
 * Performs a fast, secure logout by clearing client storage,
 * invalidating the session cookie, and redirecting instantly to the root welcome screen ('/').
 */
export async function handleStudentLogout(): Promise<void> {
  if (typeof window === 'undefined') return;

  // 0. Remove browser push subscription before session cookie is cleared (prevents shared-device alert leaks)
  const unsubscribePushTask = Promise.race([
    (async () => {
      if (!('serviceWorker' in navigator)) return;
      const reg = await navigator.serviceWorker.getRegistration('/').catch(() => undefined);
      const sub = await reg?.pushManager?.getSubscription().catch(() => null);
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe().catch(() => {});
        await fetch(
          `/api/notifications?type=push&endpoint=${encodeURIComponent(endpoint)}`,
          { method: 'DELETE', credentials: 'same-origin', keepalive: true }
        ).catch(() => {});
      }
    })(),
    new Promise<void>((resolve) => setTimeout(resolve, 400)),
  ]);
  await unsubscribePushTask;

  // 1. Synchronously purge student-specific keys from localStorage (<1ms)
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (
        key &&
        (key.startsWith('vl_offline_') ||
          key.startsWith('vision_') ||
          key.startsWith('supabase.'))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch (err) {
    console.warn('[OfflineStore] Failed to clear localStorage on logout:', err);
  }

  // 2. Client-side cookie fallback purge
  try {
    document.cookie = 'vision_learn_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT; Max-Age=0; SameSite=Lax';
  } catch {}

  // 3 & 4. Clear IndexedDB/CacheStorage (bounded wait) and invalidate server session cookie cleanly
  const clearCacheTask = Promise.race([
    clearAllOfflineData().catch((err) => {
      console.warn('[OfflineStore] Offline data purge:', err);
    }),
    new Promise<void>((resolve) => setTimeout(resolve, 600)),
  ]);

  const serverLogoutTask = fetch('/api/logout', {
    method: 'POST',
    headers: { Accept: 'application/json' },
    keepalive: true,
  }).catch((err) => {
    console.warn('[OfflineStore] Network logout ping:', err);
  });

  await Promise.allSettled([clearCacheTask, serverLogoutTask]);

  // 5. Navigate to http://localhost:3000 (or configured main website in production)
  const redirectUrl = process.env.NEXT_PUBLIC_MAIN_WEBSITE_URL ||
    (typeof window !== 'undefined' && window.location.hostname === 'localhost'
      ? 'http://localhost:3000'
      : (process.env.NODE_ENV === 'production' ? 'https://visionitinstitute.com' : 'http://localhost:3000'));

  window.location.replace(redirectUrl);
}

/**
 * Auto-sync trigger on reconnection
 */
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    console.log('[OfflineStore] Device came online — triggering background sync');
    CacheManager.syncPending().catch((err) => {
      console.warn('[OfflineStore] Background sync error:', err);
    });
  });
}

