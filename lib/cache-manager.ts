import { db } from './db';

export class CacheManager {
  /**
   * Generic fetcher with Stale-While-Revalidate logic
   */
  static async fetchWithCache<T>(
    key: string,
    table: { get: (key: string) => Promise<any>, bulkPut: (data: any[]) => Promise<any>, put: (data: any) => Promise<any>, name: string },
    supabaseQuery: () => Promise<{ data: any; error: any }>,
    options: { forceRefresh?: boolean; ttl?: number } = {}
  ): Promise<T | null> {
    const { forceRefresh = false, ttl = 3600000 } = options; // Default 1 hour TTL

    // 1. Check local cache
    const cached = await table.get(key);
    const now = Date.now();

    const isStale = !cached || (now - (cached.last_fetched || 0) > ttl);

    // 2. If forced refresh or stale, trigger background fetch
    if (forceRefresh || isStale) {
      this.triggerBackgroundFetch(key, table, supabaseQuery);
    }

    // 3. Return cached version immediately if available
    return cached as T;
  }

  private static async triggerBackgroundFetch(
    key: string,
    table: { bulkPut: (data: any[]) => Promise<any>, put: (data: any) => Promise<any>, name: string },
    supabaseQuery: () => Promise<{ data: any; error: any }>
  ) {
    try {
      const { data, error } = await supabaseQuery();
      if (error) throw error;

      if (data) {
        const dataToSave = Array.isArray(data) 
          ? data.map((item: any) => ({ ...item, last_fetched: Date.now() }))
          : { ...data, last_fetched: Date.now() };

        if (Array.isArray(dataToSave)) {
          await table.bulkPut(dataToSave);
        } else {
          await table.put(dataToSave);
        }
        
        console.log(`[CacheManager] Updated ${table.name} in background`);
      }
    } catch (err) {
      console.warn(`[CacheManager] Background fetch failed for ${key}:`, err);
    }
  }

  /**
   * Save progress with offline queueing via authenticated /api/progress
   */
  static async saveProgress(userId: string, lessonId: string, completed: boolean) {
    const id = `${userId}_${lessonId}`;
    const progressData = {
      id,
      user_id: userId,
      lesson_id: lessonId,
      completed,
      last_updated: new Date().toISOString(),
      is_synced: false
    };

    // 1. Save locally first
    await db.progress.put(progressData);

    // 2. Sync via server-authenticated endpoint (uses session cookie + enrollment check)
    try {
      if (typeof window === 'undefined') return;
      const res = await fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lessonId, completed })
      });

      if (res.ok) {
        await db.progress.update(id, { is_synced: true });
        return;
      }

      if (res.status >= 500) {
        throw new Error(`Server error ${res.status}`);
      }
    } catch {
      // Offline or transient failure — queue for background sync when back online
      console.warn('[CacheManager] Offline: Progress saved locally, will sync later.');
      await db.sync_queue.add({
        table: 'user_progress',
        action: 'UPSERT',
        data: { user_id: userId, lesson_id: lessonId, completed, last_watched_at: progressData.last_updated },
        timestamp: Date.now()
      });
    }
  }

  /**
   * Manual sync trigger
   */
  static async syncPending() {
    if (typeof window === 'undefined') return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const pending = await db.sync_queue.toArray();
    if (pending.length === 0) return;

    console.log(`[CacheManager] Syncing ${pending.length} pending items...`);

    for (const item of pending) {
      try {
        if (item.table === 'user_progress' && item.data?.lesson_id) {
          const res = await fetch('/api/progress', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              lessonId: item.data.lesson_id,
              completed: Boolean(item.data.completed),
            }),
          });

          if (res.ok) {
            await db.sync_queue.delete(item.id!);
            const id = `${item.data.user_id}_${item.data.lesson_id}`;
            await db.progress.update(id, { is_synced: true });
          } else if (res.status === 400 || res.status === 403 || res.status === 404) {
            await db.sync_queue.delete(item.id!);
          } else {
            break;
          }
        }
      } catch (err) {
        console.warn('[CacheManager] Sync deferred for item:', item, err);
        break;
      }
    }
  }
}
