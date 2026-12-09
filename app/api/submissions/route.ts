import { NextResponse } from "next/server";
import { getActiveStudentSession } from "@/lib/auth-session";
import {
  requireAuthenticatedStudent,
  verifyStudentEnrolledInCourse,
} from "@/lib/curriculum-api-auth";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import { parseMcqQuestionsFromNotes } from "@/lib/mcq-parser";
import { dispatchAdminNotification } from "@/lib/admin-notifications";

function getDbClient() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();
}

async function resolveLessonCourseId(
  supabase: ReturnType<typeof createPublicSupabaseClient>,
  lessonId: string
): Promise<{ courseId: string | null; title: string; notesContent: string | null; found: boolean }> {
  const { data: lesson } = await supabase
    .from("lessons")
    .select("id, title, course_id, module_id, notes_content")
    .eq("id", lessonId)
    .maybeSingle();

  if (!lesson) {
    return { courseId: null, title: "", notesContent: null, found: false };
  }

  let courseId: string | null = lesson.course_id || null;
  if (!courseId && lesson.module_id) {
    const { data: mod } = await supabase
      .from("lms_modules")
      .select("course_id")
      .eq("id", lesson.module_id)
      .maybeSingle();
    courseId = mod?.course_id || null;
  }

  return {
    courseId,
    title: lesson.title || "Lesson",
    notesContent: lesson.notes_content || null,
    found: true,
  };
}

async function resolveAssignmentAuthorization(
  readSupabase: ReturnType<typeof createPublicSupabaseClient>,
  userId: string,
  assignmentId: string
): Promise<{ allowed: boolean; title: string; status: number }> {
  const { data: assignment } = await readSupabase
    .from("assignments")
    .select("id, title, course_id, assignment_courses(course_id)")
    .eq("id", assignmentId)
    .maybeSingle();

  if (!assignment) {
    return { allowed: false, title: "", status: 404 };
  }

  const candidateCourseIds = new Set<string>();
  if (assignment.course_id) candidateCourseIds.add(assignment.course_id);
  const linked = assignment.assignment_courses as Array<{ course_id?: string }> | null;
  if (Array.isArray(linked)) {
    linked.forEach((row) => {
      if (row?.course_id) candidateCourseIds.add(row.course_id);
    });
  }

  if (candidateCourseIds.size === 0) {
    return { allowed: false, title: assignment.title || "Project", status: 403 };
  }

  for (const cid of candidateCourseIds) {
    const check = await verifyStudentEnrolledInCourse(readSupabase, userId, cid);
    if (check.enrolled) {
      return { allowed: true, title: assignment.title || "Project", status: 200 };
    }
  }

  return { allowed: false, title: assignment.title || "Project", status: 403 };
}

export async function GET(request: Request) {
  try {
    const session = await getActiveStudentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const lessonId = searchParams.get("lessonId")?.trim();
    if (!lessonId) {
      return NextResponse.json({ error: "Missing lessonId" }, { status: 400 });
    }

    const supabase = getDbClient();
    const { data, error } = await supabase
      .from("submissions")
      .select("id, lesson_id, assignment_id, status, content_url, score, feedback, submitted_at, graded_at")
      .eq("student_id", session.id)
      .eq("lesson_id", lessonId)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ submission: data || null });
  } catch {
    return NextResponse.json({ error: "Failed to load submission" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthenticatedStudent();
    if ("errorResponse" in auth) return auth.errorResponse;

    const body = await request.json().catch(() => ({}));
    const {
      mode,
      source,
      lessonId,
      assignmentId,
      contentUrl,
      status = "submitted",
      selectedAnswers,
    } = body as {
      mode?: unknown;
      source?: unknown;
      lessonId?: unknown;
      assignmentId?: unknown;
      contentUrl?: unknown;
      status?: unknown;
      selectedAnswers?: unknown;
    };

    const writeDb = getDbClient();

    // 1. Inline Lesson Quiz Mode (server-side grading)
    if (mode === "lesson_quiz") {
      if (typeof lessonId !== "string" || !lessonId.trim()) {
        return NextResponse.json({ error: "Missing lessonId" }, { status: 400 });
      }

      const cleanLessonId = lessonId.trim();
      const lessonInfo = await resolveLessonCourseId(auth.supabase, cleanLessonId);
      if (!lessonInfo.found) {
        return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
      }
      if (!lessonInfo.courseId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const enrollCheck = await verifyStudentEnrolledInCourse(
        auth.supabase,
        auth.userId,
        lessonInfo.courseId
      );
      if (enrollCheck.errorResponse) return enrollCheck.errorResponse;

      const questions = parseMcqQuestionsFromNotes(lessonInfo.notesContent);
      const answerMap =
        selectedAnswers && typeof selectedAnswers === "object" && !Array.isArray(selectedAnswers)
          ? (selectedAnswers as Record<string, unknown>)
          : {};

      let correctCount = 0;
      questions.forEach((q) => {
        if (Number(answerMap[q.id]) === q.correct_option_index) {
          correctCount++;
        }
      });

      const scoreStr = `${correctCount}/${questions.length}`;
      const { data, error } = await writeDb
        .from("submissions")
        .upsert(
          [
            {
              lesson_id: cleanLessonId,
              student_id: auth.userId,
              content_url: `Completed Quiz: Score ${scoreStr}`,
              status: "submitted",
              score: scoreStr,
            },
          ],
          { onConflict: "lesson_id,student_id" }
        )
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        submission: data,
        correctCount,
        totalQuestions: questions.length,
        score: scoreStr,
      });
    }

    // 2. Assignment / Practical Project Submission Mode
    if (status !== "draft" && status !== "submitted") {
      return NextResponse.json({ error: "Invalid submission status" }, { status: 400 });
    }
    if (typeof contentUrl !== "string" || !contentUrl.trim() || contentUrl.length > 100_000) {
      return NextResponse.json({ error: "Invalid submission content" }, { status: 400 });
    }

    const session = await getActiveStudentSession();
    const studentDisplayName = session?.name || "Student";

    if (source === "lesson" || (typeof lessonId === "string" && lessonId.trim() && !assignmentId)) {
      if (typeof lessonId !== "string" || !lessonId.trim()) {
        return NextResponse.json({ error: "Missing lessonId" }, { status: 400 });
      }
      const cleanLessonId = lessonId.trim();
      const lessonInfo = await resolveLessonCourseId(auth.supabase, cleanLessonId);
      if (!lessonInfo.found) {
        return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
      }
      if (!lessonInfo.courseId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const enrollCheck = await verifyStudentEnrolledInCourse(
        auth.supabase,
        auth.userId,
        lessonInfo.courseId
      );
      if (enrollCheck.errorResponse) return enrollCheck.errorResponse;

      const { data, error } = await writeDb
        .from("submissions")
        .upsert(
          [
            {
              lesson_id: cleanLessonId,
              student_id: auth.userId,
              content_url: contentUrl.trim(),
              status,
            },
          ],
          { onConflict: "lesson_id,student_id" }
        )
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      const safeTitle = lessonInfo.title.replace(/[\r\n]+/g, " ").trim().slice(0, 150);
      await dispatchAdminNotification({
        title: "Nayi Assignment Submission 📥",
        message: `${studentDisplayName} ne "${safeTitle}" submit kiya.`,
        type: "assignment_submission",
        url: "/lms/projects",
      });

      return NextResponse.json({ success: true, submission: data });
    }

    if (typeof assignmentId !== "string" || !assignmentId.trim()) {
      return NextResponse.json({ error: "Missing assignmentId" }, { status: 400 });
    }

    const cleanAssignmentId = assignmentId.trim();
    const authResult = await resolveAssignmentAuthorization(
      auth.supabase,
      auth.userId,
      cleanAssignmentId
    );
    if (!authResult.allowed) {
      return NextResponse.json(
        { error: authResult.status === 404 ? "Assignment not found" : "Forbidden" },
        { status: authResult.status }
      );
    }

    const { data, error } = await writeDb
      .from("submissions")
      .upsert(
        [
          {
            assignment_id: cleanAssignmentId,
            student_id: auth.userId,
            content_url: contentUrl.trim(),
            status,
          },
        ],
        { onConflict: "assignment_id,student_id" }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const safeTitle = authResult.title.replace(/[\r\n]+/g, " ").trim().slice(0, 150);
    await dispatchAdminNotification({
      title: "Nayi Assignment Submission 📥",
      message: `${studentDisplayName} ne "${safeTitle}" submit kiya.`,
      type: "assignment_submission",
      url: "/lms/projects",
    });

    return NextResponse.json({ success: true, submission: data });
  } catch {
    return NextResponse.json({ error: "Failed to save submission" }, { status: 500 });
  }
}
