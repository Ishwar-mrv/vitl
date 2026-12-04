import { NextResponse } from "next/server";
import { LIGHT_LESSON_COLUMNS, requireAuthenticatedStudent } from "@/lib/curriculum-api-auth";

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

    const { supabase } = auth;

    // Verify chapter exists and belongs to a module inside courseId
    const { data: chapterRow, error: chErr } = await supabase
      .from("lms_chapters")
      .select("id, module_id, lms_modules!inner(course_id)")
      .eq("id", chapterId)
      .maybeSingle();

    if (chErr) {
      return NextResponse.json({ error: chErr.message }, { status: 500 });
    }

    const chapterCourseId = (chapterRow as any)?.lms_modules?.course_id;
    if (!chapterRow || (chapterCourseId && chapterCourseId !== courseId)) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }

    const { data: lessons, error: lessonsErr } = await supabase
      .from("lessons")
      .select(LIGHT_LESSON_COLUMNS)
      .eq("chapter_id", chapterId)
      .order("order_index", { ascending: true });

    if (lessonsErr) {
      return NextResponse.json({ error: lessonsErr.message }, { status: 500 });
    }

    return NextResponse.json({
      courseId,
      chapterId,
      moduleId: chapterRow.module_id,
      lessons: lessons || [],
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to load chapter topics" },
      { status: 500 }
    );
  }
}
