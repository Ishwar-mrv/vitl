import { redirect } from "next/navigation";
import { getActiveStudentSession } from "@/lib/auth-session";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import CertificatesClient from "./CertificatesClient";

export default async function CertificatesPage() {
  const session = await getActiveStudentSession();
  if (!session) redirect("/login");

  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();

  // Fetch student, enrollments, user progress, modules, and test results in parallel
  const [studentRes, enrollmentsRes, progressRes, modulesRes, testResultsRes] = await Promise.all([
    supabase
      .from("students")
      .select("id, name, student_id, batch, created_at, status, admission_status")
      .eq("id", session.id)
      .single(),
    supabase
      .from("enrollments")
      .select(`
        id,
        course_id,
        batch,
        progress_percentage,
        enrolled_at,
        courses (id, title, course_code, curriculum)
      `)
      .eq("student_id", session.id),
    supabase
      .from("user_progress")
      .select("lesson_id")
      .eq("user_id", session.id)
      .eq("completed", true),
    supabase
      .from("lms_modules")
      .select("id, course_id, lessons(id)"),
    supabase
      .from("test_results")
      .select("test_id, score, total_questions, completed_at, tests(title)")
      .eq("student_id", session.id)
  ]);

  const student = studentRes.data;
  const enrollments: any[] = enrollmentsRes.data || [];
  if (
    enrollments.length === 0 ||
    ["unadmitted", "pending"].includes((student?.admission_status || "").toLowerCase()) ||
    ["unadmitted", "pending"].includes((student?.status || "").toLowerCase())
  ) {
    redirect("/dashboard");
  }
  const progressRecords = progressRes.data || [];
  const modules = modulesRes.data || [];
  const testResults = testResultsRes.data || [];

  const completedLessonIds = new Set(progressRecords.map((p: any) => p.lesson_id));

  // Map module lessons per course
  const courseLessonsMap: Record<string, string[]> = {};
  modules.forEach((m: any) => {
    if (m.course_id) {
      if (!courseLessonsMap[m.course_id]) courseLessonsMap[m.course_id] = [];
      (m.lessons || []).forEach((l: any) => courseLessonsMap[m.course_id].push(l.id));
    }
  });

  // Calculate live course progress
  const coursesProgress = enrollments.map((e: any) => {
    const course = e.courses || {};
    const lessonIds = courseLessonsMap[e.course_id] || [];
    const totalLessons = lessonIds.length;
    const completedCount = lessonIds.filter(id => completedLessonIds.has(id)).length;
    const progress = totalLessons > 0
      ? Math.round((completedCount / totalLessons) * 100)
      : (typeof e.progress_percentage === "number" ? e.progress_percentage : 0);

    return {
      courseId: e.course_id,
      title: course.title || "Course",
      courseCode: course.course_code || "CRS",
      progress,
      completedLessons: completedCount,
      totalLessons,
      enrolledAt: e.enrolled_at || student?.created_at,
      isCompleted: progress >= 100
    };
  });

  const studentName = student?.name || session.name || "Student";
  const studentId = student?.student_id || "VL-2026";
  const mainCourseTitle = enrollments[0]?.courses?.title || "My Course";

  return (
    <CertificatesClient 
      studentName={studentName}
      studentId={studentId}
      courseTitle={mainCourseTitle}
      coursesProgress={coursesProgress}
      testResults={testResults}
    />
  );
}
