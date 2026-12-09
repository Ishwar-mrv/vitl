import { NextResponse } from "next/server";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase-server";
import { getActiveStudentSession } from "@/lib/auth-session";

export async function POST(request: Request) {
  try {
    const session = await getActiveStudentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { lessonId, completed } = body || {};

    if (typeof lessonId !== "string" || !lessonId.trim() || typeof completed !== "boolean") {
      return NextResponse.json({ error: "Invalid lessonId or completed state" }, { status: 400 });
    }

    const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createAdminSupabaseClient()
      : await createServerSupabaseClient();

    // 1. Verify lesson belongs to a course the authenticated student is enrolled in
    const { data: lesson, error: lessonErr } = await supabase
      .from("lessons")
      .select("course_id, module_id")
      .eq("id", lessonId)
      .maybeSingle();

    if (lessonErr) {
      return NextResponse.json({ error: lessonErr.message }, { status: 500 });
    }
    if (!lesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    let courseId: string | null = lesson.course_id || null;
    if (!courseId && lesson.module_id) {
      const { data: moduleData, error: moduleErr } = await supabase
        .from("lms_modules")
        .select("course_id")
        .eq("id", lesson.module_id)
        .maybeSingle();

      if (moduleErr) {
        return NextResponse.json({ error: moduleErr.message }, { status: 500 });
      }
      courseId = moduleData?.course_id || null;
    }

    if (!courseId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data: enrollment, error: enrollErr } = await supabase
      .from("enrollments")
      .select("id")
      .eq("student_id", session.id)
      .eq("course_id", courseId)
      .limit(1)
      .maybeSingle();

    if (enrollErr) {
      return NextResponse.json({ error: enrollErr.message }, { status: 500 });
    }
    if (!enrollment) {
      return NextResponse.json(
        { error: "Forbidden: not enrolled in this course" },
        { status: 403 }
      );
    }

    // 2. Upsert into user_progress
    const { error: upsertError } = await supabase
      .from("user_progress")
      .upsert(
        {
          user_id: session.id,
          lesson_id: lessonId,
          completed,
          last_watched_at: new Date().toISOString()
        },
        { onConflict: "user_id,lesson_id" }
      );

    if (upsertError) {
      return NextResponse.json({ error: upsertError.message }, { status: 500 });
    }

    // 3. Calculate real percentage for this enrolled course
    let progressPercentage = 0;
    const { data: allModules } = await supabase
      .from("lms_modules")
      .select("id, lessons(id)")
      .eq("course_id", courseId);

    const allLessonIds: string[] = [];
    (allModules || []).forEach((m: any) => {
      (m.lessons || []).forEach((l: any) => {
        if (l.id) allLessonIds.push(l.id);
      });
    });

    if (allLessonIds.length > 0) {
      // Count completed lessons for this student
      const { count: completedCount } = await supabase
        .from("user_progress")
        .select("lesson_id", { count: "exact", head: true })
        .eq("user_id", session.id)
        .eq("completed", true)
        .in("lesson_id", allLessonIds);

      progressPercentage = Math.round(((completedCount || 0) / allLessonIds.length) * 100);

      // Update enrollments table
      await supabase
        .from("enrollments")
        .update({
          progress_percentage: progressPercentage,
          last_lesson_id: lessonId
        })
        .eq("student_id", session.id)
        .eq("course_id", courseId);
    }

    return NextResponse.json({
      success: true,
      progress_percentage: progressPercentage
    });

  } catch (error: any) {
    console.error("Progress API Error:", error);
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}

