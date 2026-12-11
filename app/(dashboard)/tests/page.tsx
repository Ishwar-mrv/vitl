import { redirect } from "next/navigation";
import { getActiveStudentSession } from "@/lib/auth-session";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import { parseMcqQuestionsFromNotes } from "@/lib/mcq-parser";
import TestsClient from "@/app/(dashboard)/tests/TestsClient";

export default async function TestsPage() {
  const session = await getActiveStudentSession();
  if (!session) redirect("/login");

  const studentId = session.id;
  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();

  // 1. Fetch Student Batch, Enrollments, Results, Submissions & Progress in parallel
  const [studentRes, enrollmentRes, resultsRes, submissionsRes, progressRes] = await Promise.all([
    supabase.from("students").select("batch, status, admission_status").eq("id", studentId).single(),
    supabase.from("enrollments").select("course_id, batch, courses(title)").eq("student_id", studentId),
    supabase.from("test_results").select("test_id, score, total_questions, completed_at").eq("student_id", studentId),
    supabase.from("submissions").select("lesson_id, score, status, content_url, submitted_at").eq("student_id", studentId),
    supabase.from("user_progress").select("lesson_id").eq("user_id", studentId).eq("completed", true),
  ]);

  const student = studentRes.data;
  const enrollments: any[] = enrollmentRes.data || [];
  if (
    enrollments.length === 0 ||
    ["unadmitted", "pending"].includes((student?.admission_status || "").toLowerCase()) ||
    ["unadmitted", "pending"].includes((student?.status || "").toLowerCase())
  ) {
    redirect("/dashboard");
  }
  const courseIds = enrollments.map(e => e.course_id).filter(Boolean);
  const activeBatch = (student?.batch || enrollments[0]?.batch || "").trim();

  // 2. Fetch Schedules, Batches, Modules, Chapters, Tests, and Quiz Lessons in ONE parallel batch
  const schedulesQuery = courseIds.length > 0
    ? supabase.from("schedules").select("*, courses(title)").or(`course_id.in.(${courseIds.join(",")}),course_id.is.null`).order("date", { ascending: true })
    : supabase.from("schedules").select("*, courses(title)").is("course_id", null).order("date", { ascending: true });

  const [schedulesRes, batchesRes, modulesRes, chaptersRes, testsRes, quizLessonsRes] = await Promise.all([
    schedulesQuery,
    courseIds.length > 0 ? supabase.from("batches").select("id, title").in("course_id", courseIds) : Promise.resolve({ data: [] }),
    courseIds.length > 0 ? supabase.from("lms_modules").select("id, title, course_id").in("course_id", courseIds) : Promise.resolve({ data: [] }),
    courseIds.length > 0 ? supabase.from("lms_chapters").select("id, title, module_id, course_id").in("course_id", courseIds) : Promise.resolve({ data: [] }),
    courseIds.length > 0
      ? supabase
          .from("tests")
          .select(`
            *,
            courses(title),
            test_questions(id)
          `)
          .in("course_id", courseIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    courseIds.length > 0
      ? supabase
          .from("lessons")
          .select("id, title, course_id, module_id, notes_content, lesson_type, type, batches, created_at, courses(title)")
          .in("course_id", courseIds)
          .or("lesson_type.eq.mcq,type.eq.mcq")
      : Promise.resolve({ data: [] }),
  ]);

  const rawSchedules = schedulesRes.data || [];
  const batches = batchesRes.data || [];
  const modules = modulesRes.data || [];
  const chapters = chaptersRes.data || [];
  const rawTests = testsRes.data || [];
  const rawQuizLessons = quizLessonsRes.data || [];

  const activeBatchLower = activeBatch.toLowerCase();
  const activeBatchMatch = batches.find((b: any) => {
    const title = b.title?.trim().toLowerCase();
    return title && (title.includes(activeBatchLower) || activeBatchLower.includes(title));
  });
  const activeBatchId = activeBatchMatch?.id || null;

  // Filter schedules by student's active batch or all batches
  const schedules = rawSchedules.filter((s: any) => {
    const sBatch = (s.batch || "").trim().toLowerCase();
    const batchMatch = !sBatch || sBatch === "all batches" || sBatch === "all" || !activeBatchLower || sBatch === activeBatchLower || (activeBatchId && sBatch === activeBatchId.toLowerCase());
    return batchMatch;
  });

  const tests = (rawTests || []).filter(t => {
    // Hide unpublished tests (keep undefined/null as visible so tests are not hidden prematurely)
    if (t.is_published === false) return false;

    // Filter by batches array if defined
    if (Array.isArray(t.batches) && t.batches.length > 0) {
      return t.batches.some((b: string) => {
        const bLower = (b || "").trim().toLowerCase();
        return bLower === activeBatchLower || bLower === "all" || bLower === "all batches" || (activeBatchId && (b === activeBatchId || bLower === activeBatchId.toLowerCase()));
      });
    }

    // Filter by single batch string if defined
    if (t.batch && t.batch !== "All Batches" && t.batch.trim().toLowerCase() !== "all") {
      const tBatchLower = t.batch.trim().toLowerCase();
      return tBatchLower === activeBatchLower || (activeBatchId && (t.batch === activeBatchId || tBatchLower === activeBatchId.toLowerCase()));
    }

    return true;
  });

  // Filter quiz lessons by student's batch and strip raw notes/answers before serializing to client
  const quizLessons = (rawQuizLessons || [])
    .filter((ql: any) => {
      if (Array.isArray(ql.batches) && ql.batches.length > 0) {
        return ql.batches.some((b: string) => {
          const bLower = (b || "").trim().toLowerCase();
          return bLower === activeBatchLower || bLower === "all" || bLower === "all batches" || (activeBatchId && b === activeBatchId);
        });
      }
      return true;
    })
    .map((ql: any) => ({
      id: ql.id,
      title: ql.title,
      course_id: ql.course_id,
      module_id: ql.module_id,
      lesson_type: ql.lesson_type,
      type: ql.type,
      batches: ql.batches,
      created_at: ql.created_at,
      courses: ql.courses,
      questions_count: parseMcqQuestionsFromNotes(ql.notes_content).length,
    }));

  const results = resultsRes.data || [];
  const quizSubmissions = submissionsRes.data || [];
  const completedLessonIds = (progressRes.data || []).map(p => p.lesson_id);

  const courseTitle = enrollments[0]?.courses?.title || "My Course";

  return (
    <TestsClient 
      initialTests={tests || []} 
      modules={modules}
      chapters={chapters}
      schedules={schedules || []}
      activeBatch={activeBatch}
      activeBatchId={activeBatchId}
      studentId={studentId} 
      initialResults={results} 
      quizLessons={quizLessons || []}
      quizSubmissions={quizSubmissions}
      initialCompletedLessons={completedLessonIds}
      courseTitle={courseTitle}
    />
  );
}
