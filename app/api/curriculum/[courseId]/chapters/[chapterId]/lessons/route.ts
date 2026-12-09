import { NextResponse } from "next/server";
import {
  LIGHT_LESSON_COLUMNS,
  requireAuthenticatedStudent,
  verifyStudentEnrolledInCourse,
} from "@/lib/curriculum-api-auth";
import {
  getStudentCourseBatchContext,
  isAssignedToBatch,
  isLessonScheduledForBatch,
} from "@/lib/schedule-filter";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ courseId: string; chapterId: string }> }
) {
  try {
    const auth = await requireAuthenticatedStudent();
    if ("errorResponse" in auth) return auth.errorResponse;

    const { courseId, chapterId } = await params;
    if (!courseId || !chapterId) {
      return NextResponse.json({ error: "Missing courseId or chapterId" }, { status: 400 });
    }

    const { userId, supabase } = auth;
    const enrollmentCheck = await verifyStudentEnrolledInCourse(supabase, userId, courseId);
    if (enrollmentCheck.errorResponse) return enrollmentCheck.errorResponse;

    // Verify chapter belongs to courseId & fetch batch/schedule context in parallel
    const [chapterRes, batchCtx] = await Promise.all([
      supabase
        .from("lms_chapters")
        .select("id, module_id, title, batches, lms_modules!inner(course_id, batches)")
        .eq("id", chapterId)
        .maybeSingle(),
      getStudentCourseBatchContext(supabase, userId, courseId),
    ]);

    if (chapterRes.error) {
      return NextResponse.json({ error: chapterRes.error.message }, { status: 500 });
    }

    const chapterRow = chapterRes.data as any;
    const chapterCourseId = chapterRow?.lms_modules?.course_id;
    if (!chapterRow || (chapterCourseId && chapterCourseId !== courseId)) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }

    const { activeBatch, activeBatchId, allSchedules } = batchCtx;
    if (
      !isAssignedToBatch(chapterRow.lms_modules, activeBatchId) ||
      !isAssignedToBatch(chapterRow, activeBatchId)
    ) {
      return NextResponse.json({
        courseId,
        chapterId,
        moduleId: chapterRow.module_id,
        lessons: [],
      });
    }

    const { data: lessons, error: lessonsErr } = await supabase
      .from("lessons")
      .select(LIGHT_LESSON_COLUMNS)
      .eq("chapter_id", chapterId)
      .order("order_index", { ascending: true });

    if (lessonsErr) {
      return NextResponse.json({ error: lessonsErr.message }, { status: 500 });
    }

    // Filter out lessons with no schedule for this student's batch
    const scheduledLessons = (lessons || []).filter((l: any) =>
      isLessonScheduledForBatch(l, allSchedules, activeBatch, activeBatchId)
    );

    return NextResponse.json({
      courseId,
      chapterId,
      moduleId: chapterRow.module_id,
      lessons: scheduledLessons,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to load chapter topics" },
      { status: 500 }
    );
  }
}
