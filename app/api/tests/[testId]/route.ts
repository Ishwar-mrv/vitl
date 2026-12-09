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

async function resolveQuizLesson(
  supabase: ReturnType<typeof createPublicSupabaseClient>,
  lessonId: string
) {
  const { data: lesson, error } = await supabase
    .from("lessons")
    .select("id, title, course_id, module_id, notes_content")
    .eq("id", lessonId)
    .maybeSingle();

  if (error || !lesson) {
    return { found: false as const, error: error?.message };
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

  return { found: true as const, lesson, courseId };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ testId: string }> }
) {
  try {
    const auth = await requireAuthenticatedStudent();
    if ("errorResponse" in auth) return auth.errorResponse;

    const { testId } = await params;
    if (!testId) {
      return NextResponse.json({ error: "Missing testId" }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const isQuiz = searchParams.get("type") === "quiz";

    if (isQuiz) {
      const quizData = await resolveQuizLesson(auth.supabase, testId);
      if (!quizData.found) {
        return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
      }
      if (!quizData.courseId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const enrollCheck = await verifyStudentEnrolledInCourse(
        auth.supabase,
        auth.userId,
        quizData.courseId
      );
      if (enrollCheck.errorResponse) return enrollCheck.errorResponse;

      const parsed = parseMcqQuestionsFromNotes(quizData.lesson.notes_content);
      const clientQuestions = parsed.map((q) => ({
        id: q.id,
        question_text: q.question_text,
        options: q.options,
      }));

      return NextResponse.json({ questions: clientQuestions });
    }

    const { data: test, error: testErr } = await auth.supabase
      .from("tests")
      .select("id, title, course_id, duration_minutes, is_published")
      .eq("id", testId)
      .maybeSingle();

    if (testErr) {
      return NextResponse.json({ error: testErr.message }, { status: 500 });
    }
    if (!test) {
      return NextResponse.json({ error: "Test not found" }, { status: 404 });
    }
    if (test.is_published === false) {
      return NextResponse.json({ error: "Test is not published" }, { status: 403 });
    }
    if (!test.course_id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const enrollCheck = await verifyStudentEnrolledInCourse(
      auth.supabase,
      auth.userId,
      test.course_id
    );
    if (enrollCheck.errorResponse) return enrollCheck.errorResponse;

    const { data: questions, error: qErr } = await auth.supabase
      .from("test_questions")
      .select("id, test_id, question_text, options, order_index")
      .eq("test_id", testId)
      .order("order_index", { ascending: true });

    if (qErr) {
      return NextResponse.json({ error: qErr.message }, { status: 500 });
    }

    return NextResponse.json({
      questions: questions || [],
      durationMinutes: test.duration_minutes || 0,
    });
  } catch {
    return NextResponse.json({ error: "Failed to load test questions" }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ testId: string }> }
) {
  try {
    const auth = await requireAuthenticatedStudent();
    if ("errorResponse" in auth) return auth.errorResponse;

    const { testId } = await params;
    if (!testId) {
      return NextResponse.json({ error: "Missing testId" }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const { answers, isQuizLesson } = body as {
      answers?: unknown;
      isQuizLesson?: unknown;
    };

    const answerMap =
      answers && typeof answers === "object" && !Array.isArray(answers)
        ? (answers as Record<string, unknown>)
        : {};

    const session = await getActiveStudentSession();
    const studentName = session?.name || "Student";
    const writeDb = getDbClient();
    const nowIso = new Date().toISOString();

    if (isQuizLesson === true) {
      const quizData = await resolveQuizLesson(auth.supabase, testId);
      if (!quizData.found) {
        return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
      }
      if (!quizData.courseId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const enrollCheck = await verifyStudentEnrolledInCourse(
        auth.supabase,
        auth.userId,
        quizData.courseId
      );
      if (enrollCheck.errorResponse) return enrollCheck.errorResponse;

      const questions = parseMcqQuestionsFromNotes(quizData.lesson.notes_content);
      let correctCount = 0;
      questions.forEach((q, idx) => {
        const selected = answerMap[String(idx)] ?? answerMap[q.id];
        if (typeof selected === "number" && selected === q.correct_option_index) {
          correctCount++;
        }
      });

      const totalQuestions = questions.length;
      const percentage = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

      const safeSubmissionsPayload = JSON.stringify(answerMap).slice(0, 50_000);
      await Promise.all([
        writeDb.from("submissions").upsert(
          {
            student_id: auth.userId,
            lesson_id: testId,
            status: "submitted",
            score: correctCount,
            content_url: safeSubmissionsPayload,
            submitted_at: nowIso,
          },
          { onConflict: "student_id,lesson_id" }
        ),
        writeDb.from("user_progress").upsert(
          {
            user_id: auth.userId,
            lesson_id: testId,
            completed: true,
            last_watched_at: nowIso,
          },
          { onConflict: "user_id,lesson_id" }
        ),
        writeDb.from("test_results").upsert(
          {
            test_id: testId,
            student_id: auth.userId,
            score: correctCount,
            total_questions: totalQuestions,
            completed_at: nowIso,
          },
          { onConflict: "test_id,student_id" }
        ),
      ]);

      const safeTitle = (quizData.lesson.title || "Quiz").replace(/[\r\n]+/g, " ").trim().slice(0, 150);
      await dispatchAdminNotification({
        title: "Naya Test Result 🏆",
        message: `${studentName} ne "${safeTitle}" complete kiya (Score: ${correctCount}/${totalQuestions}, ${percentage}%).`,
        type: "test_result",
        url: "/lms/tests",
      });

      return NextResponse.json({
        success: true,
        score: correctCount,
        totalQuestions,
        completedAt: nowIso,
      });
    }

    const { data: test, error: testErr } = await auth.supabase
      .from("tests")
      .select("id, title, course_id, is_published")
      .eq("id", testId)
      .maybeSingle();

    if (testErr) {
      return NextResponse.json({ error: testErr.message }, { status: 500 });
    }
    if (!test) {
      return NextResponse.json({ error: "Test not found" }, { status: 404 });
    }
    if (test.is_published === false) {
      return NextResponse.json({ error: "Test is not published" }, { status: 403 });
    }
    if (!test.course_id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const enrollCheck = await verifyStudentEnrolledInCourse(
      auth.supabase,
      auth.userId,
      test.course_id
    );
    if (enrollCheck.errorResponse) return enrollCheck.errorResponse;

    const { data: questions, error: qErr } = await auth.supabase
      .from("test_questions")
      .select("id, correct_option_index, order_index")
      .eq("test_id", testId)
      .order("order_index", { ascending: true });

    if (qErr) {
      return NextResponse.json({ error: qErr.message }, { status: 500 });
    }

    const list = questions || [];
    let correctCount = 0;
    list.forEach((q: { id: string; correct_option_index: number }, idx: number) => {
      const selected = answerMap[String(idx)] ?? answerMap[q.id];
      if (typeof selected === "number" && selected === q.correct_option_index) {
        correctCount++;
      }
    });

    const totalQuestions = list.length;
    const percentage = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

    const { error: upsertErr } = await writeDb.from("test_results").upsert(
      {
        test_id: testId,
        student_id: auth.userId,
        score: correctCount,
        total_questions: totalQuestions,
        completed_at: nowIso,
      },
      { onConflict: "test_id,student_id" }
    );

    if (upsertErr) {
      return NextResponse.json({ error: upsertErr.message }, { status: 500 });
    }

    const safeTitle = (test.title || "Test").replace(/[\r\n]+/g, " ").trim().slice(0, 150);
    await dispatchAdminNotification({
      title: "Naya Test Result 🏆",
      message: `${studentName} ne "${safeTitle}" complete kiya (Score: ${correctCount}/${totalQuestions}, ${percentage}%).`,
      type: "test_result",
      url: "/lms/tests",
    });

    return NextResponse.json({
      success: true,
      score: correctCount,
      totalQuestions,
      completedAt: nowIso,
    });
  } catch {
    return NextResponse.json({ error: "Failed to submit test" }, { status: 500 });
  }
}
