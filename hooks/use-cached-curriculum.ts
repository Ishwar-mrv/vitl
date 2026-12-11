import { db, type Lesson, type UserProgress } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { CacheManager } from '@/lib/cache-manager';

export function useCachedCurriculum(courseId: string, userId: string, options: { lazyMode?: boolean } = {}) {
  const { lazyMode = true } = options;
  const [isInitialLoading, setIsInitialLoading] = useState(true);

  // 1. Modules & Lessons (only used when legacy full-fetch mode is explicitly enabled)
  const modules = useLiveQuery(
    () => {
      if (lazyMode) return Promise.resolve([] as Lesson[]);
      return db.lessons.where('module_id').anyOf([]).toArray();
    },
    [courseId, lazyMode]
  );

  // 2. Progress (always watched locally from Dexie for instant offline sync)
  const progress = useLiveQuery(
    () => (userId ? db.progress.where('user_id').equals(userId).toArray() : Promise.resolve([] as UserProgress[])),
    [userId]
  );

  useEffect(() => {
    if (lazyMode) {
      setIsInitialLoading(false);
      return;
    }

    const fetchAll = async () => {
      if (!courseId || !userId) return;

      await CacheManager.fetchWithCache(`modules_${courseId}`, db.lessons, async () => {
        const res = await fetch(`/api/curriculum/${encodeURIComponent(courseId)}/offline-bundle`, {
          credentials: 'same-origin',
        });
        if (!res.ok) return { data: null, error: new Error(`HTTP ${res.status}`) };
        const json = await res.json();
        const data = json?.modules;
        if (Array.isArray(data)) {
          const lessons = data.flatMap((m: { id: string; lessons?: Lesson[] }) =>
            (m.lessons || []).map((l) => ({ ...l, module_id: m.id }))
          );
          return { data: lessons, error: null };
        }
        return { data: [], error: null };
      });

      setIsInitialLoading(false);
    };

    fetchAll();
  }, [courseId, userId, lazyMode]);

  return {
    modules,
    progress,
    isLoading: isInitialLoading && !modules,
  };
}
