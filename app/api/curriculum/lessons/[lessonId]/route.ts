import { NextResponse } from "next/server";
import {
  FULL_LESSON_COLUMNS,
  requireAuthenticatedStudent,
  verifyStudentEnrolledInCourse,
} from "@/lib/curriculum-api-auth";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ lessonId: string }> }
) {
  try {
    const auth = await requireAuthenticatedStudent();
    if ("errorResponse" in auth) return auth.errorResponse;

    const { lessonId } = await params;
    if (!lessonId) {
      return NextResponse.json({ error: "Missing lessonId" }, { status: 400 });
    }

    const { userId, supabase } = auth;

    const { data: lesson, error: lessonErr } = await supabase
      .from("lessons")
      .select(FULL_LESSON_COLUMNS)
      .eq("id", lessonId)
      .maybeSingle();

    if (lessonErr) {
      return NextResponse.json({ error: lessonErr.message }, { status: 500 });
    }
    if (!lesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    if (!lesson.module_id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data: mod, error: modErr } = await supabase
      .from("lms_modules")
      .select("course_id")
      .eq("id", lesson.module_id)
      .maybeSingle();

    if (modErr) {
      return NextResponse.json({ error: modErr.message }, { status: 500 });
    }
    if (!mod?.course_id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const enrollmentCheck = await verifyStudentEnrolledInCourse(supabase, userId, mod.course_id);
    if (enrollmentCheck.errorResponse) return enrollmentCheck.errorResponse;

    // Fetch matching published tests/materials for LessonViewer footer
    let relatedTests: any[] = [];
    let relatedMaterials: any[] = [];

    const [testsRes, materialsRes] = await Promise.all([
      supabase
        .from("tests")
        .select("id, title, duration_minutes, type")
        .eq("course_id", mod.course_id)
        .eq("is_published", true),
      supabase
        .from("materials")
        .select("id, title, type, content_url, file_size, duration, batches")
        .eq("course_id", mod.course_id)
        .eq("is_published", true),
    ]);

    const lessonTitleLower = (lesson.title || "").toLowerCase();
    relatedTests = (testsRes.data || []).filter((t: any) => {
      const tTitle = (t?.title || "").toLowerCase();
      return lessonTitleLower && tTitle ? tTitle.includes(lessonTitleLower) : false;
    });
    relatedMaterials = (materialsRes.data || []).filter((m: any) => {
      const mTitle = (m?.title || "").toLowerCase();
      return lessonTitleLower && mTitle ? mTitle.includes(lessonTitleLower) : false;
    });

    return NextResponse.json({
      lesson,
      relatedTests,
      relatedMaterials,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to load lesson" },
      { status: 500 }
    );
  }
}
