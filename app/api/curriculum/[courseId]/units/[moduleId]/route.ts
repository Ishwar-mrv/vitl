import { NextResponse } from "next/server";
import {
  LIGHT_LESSON_COLUMNS,
  requireAuthenticatedStudent,
  verifyStudentEnrolledInCourse,
} from "@/lib/curriculum-api-auth";
import {
  getHighlightDatesSet,
  getMatchingScheduleForLesson,
  getStudentCourseBatchContext,
  isAssignedToBatch,
} from "@/lib/schedule-filter";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ courseId: string; moduleId: string }> }
) {
  try {
    const auth = await requireAuthenticatedStudent();
    if ("errorResponse" in auth) return auth.errorResponse;

    const { courseId, moduleId } = await params;
    if (!courseId || !moduleId) {
      return NextResponse.json({ error: "Missing courseId or moduleId" }, { status: 400 });
    }

    const { userId, supabase } = auth;
    const enrollmentCheck = await verifyStudentEnrolledInCourse(supabase, userId, courseId);
    if (enrollmentCheck.errorResponse) return enrollmentCheck.errorResponse;

    // Verify module belongs to this course and fetch student's batch/schedule context
    const [modRes, batchCtx] = await Promise.all([
      supabase
        .from("lms_modules")
        .select("id, course_id, batches")
        .eq("id", moduleId)
        .eq("course_id", courseId)
        .maybeSingle(),
      getStudentCourseBatchContext(supabase, userId, courseId),
    ]);

    if (modRes.error) {
      return NextResponse.json({ error: modRes.error.message }, { status: 500 });
    }
    if (!modRes.data) {
      return NextResponse.json({ error: "Unit not found" }, { status: 404 });
    }

    const { activeBatch, activeBatchId, allSchedules } = batchCtx;
    if (!isAssignedToBatch(modRes.data, activeBatchId)) {
      return NextResponse.json({ moduleId, courseId, chapters: [], uncategorizedLessons: [] });
    }

    const [chaptersRes, moduleLessonsRes] = await Promise.all([
      supabase
        .from("lms_chapters")
        .select("id, module_id, title, order_index, batches")
        .eq("module_id", moduleId)
        .order("order_index", { ascending: true }),
      supabase
        .from("lessons")
        .select(LIGHT_LESSON_COLUMNS)
        .eq("module_id", moduleId)
        .order("order_index", { ascending: true }),
    ]);

    if (chaptersRes.error) {
      return NextResponse.json({ error: chaptersRes.error.message }, { status: 500 });
    }
    if (moduleLessonsRes.error) {
      return NextResponse.json({ error: moduleLessonsRes.error.message }, { status: 500 });
    }

    // Keep ONLY lessons that have a matching schedule for this student's batch
    const highlightDates = getHighlightDatesSet(allSchedules, activeBatch);
    const countByChapter: Record<string, number> = {};
    const recentRefsByChapter: Record<string, { lesson_id: string; date: string; start_time?: string }[]> = {};
    const uncategorizedLessons: any[] = [];

    (moduleLessonsRes.data || []).forEach((l: any) => {
      const match = getMatchingScheduleForLesson(l, allSchedules, activeBatch, activeBatchId);
      if (!match) return;

      if (l.chapter_id) {
        countByChapter[l.chapter_id] = (countByChapter[l.chapter_id] || 0) + 1;
        if (match.date && highlightDates.has(match.date)) {
          if (!recentRefsByChapter[l.chapter_id]) recentRefsByChapter[l.chapter_id] = [];
          recentRefsByChapter[l.chapter_id].push({
            lesson_id: l.id,
            date: match.date,
            start_time: match.start_time,
          });
        }
      } else {
        uncategorizedLessons.push(l);
      }
    });

    // Exclude unscheduled / empty chapters
    const chapters = (chaptersRes.data || [])
      .filter((ch: any) => isAssignedToBatch(ch, activeBatchId) && (countByChapter[ch.id] || 0) > 0)
      .map((ch: any) => ({
        ...ch,
        lesson_count: countByChapter[ch.id] || 0,
        recent_schedule_refs: recentRefsByChapter[ch.id] || [],
      }));

    return NextResponse.json({
      moduleId,
      courseId,
      chapters,
      uncategorizedLessons,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to load unit chapters" },
      { status: 500 }
    );
  }
}
