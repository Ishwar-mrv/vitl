import { NextResponse } from "next/server";
import {
  FULL_LESSON_COLUMNS,
  requireAuthenticatedStudent,
  verifyStudentEnrolledInCourse,
} from "@/lib/curriculum-api-auth";

export async function GET(
  request: Request,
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
    const url = new URL(request.url);
    const hintedCourseId = url.searchParams.get("courseId")?.trim() || null;

    // Fast path: when courseId hint is passed, run lesson(+module join), enrollment, tests & materials in ONE round-trip!
    if (hintedCourseId && hintedCourseId !== "default") {
      const [lessonRes, enrollmentCheck, testsRes, materialsRes] = await Promise.all([
        supabase
          .from("lessons")
          .select(`${FULL_LESSON_COLUMNS}, lms_modules!inner(course_id)`)
          .eq("id", lessonId)
          .maybeSingle(),
        verifyStudentEnrolledInCourse(supabase, userId, hintedCourseId),
        supabase
          .from("tests")
          .select("id, title, duration_minutes, type")
          .eq("course_id", hintedCourseId)
          .eq("is_published", true),
        supabase
          .from("materials")
          .select("id, title, type, content_url, file_size, duration, batches")
          .eq("course_id", hintedCourseId)
          .eq("is_published", true),
      ]);

      if (lessonRes.error) {
        return NextResponse.json({ error: lessonRes.error.message }, { status: 500 });
      }
      if (!lessonRes.data) {
        return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
      }
      if (enrollmentCheck.errorResponse) return enrollmentCheck.errorResponse;

      const joinedMod = Array.isArray((lessonRes.data as any).lms_modules)
        ? (lessonRes.data as any).lms_modules[0]
        : (lessonRes.data as any).lms_modules;
      const actualCourseId = joinedMod?.course_id;
      if (!actualCourseId || actualCourseId !== hintedCourseId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const { lms_modules: _ignoreMod, ...lesson } = lessonRes.data as any;
      void _ignoreMod;

      const lessonTitleLower = (lesson.title || "").toLowerCase();
      const relatedTests = (testsRes.data || []).filter((t: any) => {
        const tTitle = (t?.title || "").toLowerCase();
        return lessonTitleLower && tTitle ? tTitle.includes(lessonTitleLower) : false;
      });
      const relatedMaterials = (materialsRes.data || []).filter((m: any) => {
        const mTitle = (m?.title || "").toLowerCase();
        return lessonTitleLower && mTitle ? mTitle.includes(lessonTitleLower) : false;
      });

      return NextResponse.json(
        { lesson, relatedTests, relatedMaterials },
        { headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=300" } }
      );
    }

    // Standard path (no courseId hint): still joins lms_modules in 1 query instead of 2
    const { data: lessonRow, error: lessonErr } = await supabase
      .from("lessons")
      .select(`${FULL_LESSON_COLUMNS}, lms_modules!inner(course_id)`)
      .eq("id", lessonId)
      .maybeSingle();

    if (lessonErr) {
      return NextResponse.json({ error: lessonErr.message }, { status: 500 });
    }
    if (!lessonRow) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    const joinedMod = Array.isArray((lessonRow as any).lms_modules)
      ? (lessonRow as any).lms_modules[0]
      : (lessonRow as any).lms_modules;
    const actualCourseId = joinedMod?.course_id;
    if (!actualCourseId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { lms_modules: _ignoreMod, ...lesson } = lessonRow as any;
    void _ignoreMod;

    // Run enrollment + tests + materials in parallel (only returning data if enrolled)
    const [enrollmentCheck, testsRes, materialsRes] = await Promise.all([
      verifyStudentEnrolledInCourse(supabase, userId, actualCourseId),
      supabase
        .from("tests")
        .select("id, title, duration_minutes, type")
        .eq("course_id", actualCourseId)
        .eq("is_published", true),
      supabase
        .from("materials")
        .select("id, title, type, content_url, file_size, duration, batches")
        .eq("course_id", actualCourseId)
        .eq("is_published", true),
    ]);

    if (enrollmentCheck.errorResponse) return enrollmentCheck.errorResponse;

    const lessonTitleLower = (lesson.title || "").toLowerCase();
    const relatedTests = (testsRes.data || []).filter((t: any) => {
      const tTitle = (t?.title || "").toLowerCase();
      return lessonTitleLower && tTitle ? tTitle.includes(lessonTitleLower) : false;
    });
    const relatedMaterials = (materialsRes.data || []).filter((m: any) => {
      const mTitle = (m?.title || "").toLowerCase();
      return lessonTitleLower && mTitle ? mTitle.includes(lessonTitleLower) : false;
    });

    return NextResponse.json(
      { lesson, relatedTests, relatedMaterials },
      { headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=300" } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to load lesson" },
      { status: 500 }
    );
  }
}
