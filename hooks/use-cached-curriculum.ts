import { db, type Lesson, type UserProgress } from '@/lib/db';
import { supabase } from '@/lib/supabase';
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

      await Promise.all([
        CacheManager.fetchWithCache(`modules_${courseId}`, db.lessons, async () => {
          const { data, error } = await supabase
            .from('lms_modules')
            .select(`id, title, order_index, lessons (*)`)
            .eq('course_id', courseId)
            .order('order_index');

          if (data) {
            const lessons = data.flatMap(m => m.lessons.map((l: any) => ({ ...l, module_id: m.id })));
            return { data: lessons, error };
          }
          return { data, error };
        }),
        CacheManager.fetchWithCache(`progress_${userId}`, db.progress, async () => {
          const { data, error } = await supabase.from('user_progress').select('*').eq('user_id', userId);
          return { data, error };
        })
      ]);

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
