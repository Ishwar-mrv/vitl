export function normalizeScheduleTitle(str: string): string {
  return (str || "").toLowerCase().replace(/[^a-z0-9]/g, "").trim();
}

export function isScheduleTypeMatch(schedule: any, lesson: any): boolean {
  const sType = (schedule?.type || "class").toLowerCase();
  const lType = (lesson?.lesson_type || lesson?.type || "video").toLowerCase();
  if (lType === "mcq") return sType === "quiz";
  if (lType === "assignment") return sType === "assignment";
  if (lType === "project") return sType === "project";
  return sType === "class" || sType === "lecture" || sType === "event";
}

export function resolveActiveBatchId(
  activeBatch: string | null | undefined,
  availableBatches: any[] = []
): string | null {
  if (!activeBatch || !availableBatches?.length) return null;
  const activeBatchLower = activeBatch.trim().toLowerCase();
  const match = availableBatches.find((b: any) => {
    const title = b?.title?.trim().toLowerCase();
    return title && (title.includes(activeBatchLower) || activeBatchLower.includes(title));
  });
  return match?.id || null;
}

export function isAssignedToBatch(entity: any, activeBatchId: string | null): boolean {
  return (
    !entity?.batches ||
    entity.batches.length === 0 ||
    Boolean(activeBatchId && entity.batches.includes(activeBatchId))
  );
}

export function getMatchingScheduleForLesson(
  lesson: any,
  allSchedules: any[],
  activeBatch: string | null | undefined,
  activeBatchId: string | null
): any | null {
  if (!lesson || !isAssignedToBatch(lesson, activeBatchId)) return null;

  const lTitle = normalizeScheduleTitle(lesson.title || "");
  if (!lTitle) return null;

  const normalizedActiveBatch = activeBatch?.trim().toLowerCase();

  const matching = (allSchedules || []).filter((s: any) => {
    const sBatch = s?.batch?.trim().toLowerCase();
    const batchMatches =
      !sBatch ||
      sBatch === "all batches" ||
      sBatch === "all" ||
      !normalizedActiveBatch ||
      sBatch === normalizedActiveBatch;
    if (!batchMatches) return false;

    const sTitle = s?.title || "";
    const parts = sTitle.split(":");
    const lessonPart = parts[parts.length - 1].trim();
    return normalizeScheduleTitle(lessonPart) === lTitle && isScheduleTypeMatch(s, lesson);
  });

  if (matching.length === 0) return null;
  if (matching.length === 1) return matching[0];
  return [...matching].sort((a: any, b: any) => {
    const timeA = new Date(`${a.date}T${a.start_time || "00:00"}`).getTime();
    const timeB = new Date(`${b.date}T${b.start_time || "00:00"}`).getTime();
    return timeB - timeA;
  })[0];
}

export function isLessonScheduledForBatch(
  lesson: any,
  allSchedules: any[],
  activeBatch: string | null | undefined,
  activeBatchId: string | null
): boolean {
  return Boolean(getMatchingScheduleForLesson(lesson, allSchedules, activeBatch, activeBatchId));
}

export function getNearTodayDateSet(): Set<string> {
  const now = Date.now();
  const dates = new Set<string>();
  [-1, 0, 1].forEach((offsetDays) => {
    const d = new Date(now + offsetDays * 86400000);
    dates.add(d.toISOString().split("T")[0]);
  });
  return dates;
}

/**
 * Returns near-today dates (timezone-safe) PLUS the latest past/current batch schedule dates
 * so that even on holidays or days with no schedule, the latest active Module/Chapter/Lesson stays highlighted.
 */
export function getHighlightDatesSet(
  allSchedules: any[] = [],
  activeBatch: string | null | undefined
): Set<string> {
  const dates = getNearTodayDateSet();
  const normalizedActiveBatch = activeBatch?.trim().toLowerCase();
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split("T")[0];

  const pastOrCurrentDates = Array.from(
    new Set(
      (allSchedules || [])
        .filter((s: any) => {
          if (!s?.date || s.date > tomorrowStr) return false;
          const sBatch = s?.batch?.trim().toLowerCase();
          return (
            !sBatch ||
            sBatch === "all batches" ||
            sBatch === "all" ||
            !normalizedActiveBatch ||
            sBatch === normalizedActiveBatch
          );
        })
        .map((s: any) => String(s.date))
    )
  ).sort((a, b) => b.localeCompare(a));

  // Keep the latest 2 active schedule dates so UTC/IST boundary + current day fallback always work
  pastOrCurrentDates.slice(0, 2).forEach((d) => dates.add(d));
  return dates;
}

export async function getStudentCourseBatchContext(
  supabase: any,
  userId: string,
  courseId: string
) {
  const [studentRes, enrollmentRes, batchesRes, schedulesRes] = await Promise.all([
    supabase.from("students").select("batch").eq("id", userId).maybeSingle(),
    supabase
      .from("enrollments")
      .select("batch")
      .eq("student_id", userId)
      .eq("course_id", courseId)
      .maybeSingle(),
    supabase.from("batches").select("id, title, timing, course_id").eq("course_id", courseId),
    supabase.from("schedules").select("title, batch, type, date, start_time").eq("course_id", courseId),
  ]);

  const activeBatch = enrollmentRes.data?.batch || studentRes.data?.batch || null;
  const batches = batchesRes.data || [];
  const activeBatchId = resolveActiveBatchId(activeBatch, batches);
  const allSchedules = schedulesRes.data || [];

  return { activeBatch, activeBatchId, batches, allSchedules };
}
