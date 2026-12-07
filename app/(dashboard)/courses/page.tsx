import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyToken } from "@/lib/auth-custom";
import { createPublicSupabaseClient } from "@/lib/supabase-server";
import { CoursesClient } from "@/components/student/CoursesClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function CoursesPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("vision_learn_session")?.value;

  if (!token) redirect("/login");

  const payload = await verifyToken(token);
  if (!payload) redirect("/login");

  const studentId = payload.id;
  const supabase = createPublicSupabaseClient();

  // 1. Fetch enrollments, student's progress, and available courses catalog in parallel
  const [enrollmentsRes, userProgressRes, allCoursesRes] = await Promise.all([
    supabase
      .from("enrollments")
      .select(`
        id,
        course_id,
        batch,
        progress_percentage,
        enrolled_at,
        courses (*)
      `)
      .eq("student_id", studentId),
    supabase
      .from("user_progress")
      .select("lesson_id")
      .eq("user_id", studentId)
      .eq("completed", true),
    supabase
      .from("courses")
      .select("*")
      .order("created_at", { ascending: false }),
  ]);

  const enrollments = enrollmentsRes.data;
  const userProgress = userProgressRes.data;
  const allCourses = allCoursesRes.data;

  const completedLessonIds = new Set((userProgress || []).map(p => p.lesson_id));

  // 3. Fetch module and lesson counts scoped only to available courses (no lesson titles/content)
  const visibleCourseIds = Array.from(
    new Set([
      ...(enrollments || []).map((e: any) => e.course_id).filter(Boolean),
      ...(allCourses || []).map((c: any) => c.id).filter(Boolean),
    ])
  );

  const { data: modules } = visibleCourseIds.length > 0
    ? await supabase
        .from("lms_modules")
        .select("id, course_id, order_index, lessons(id, order_index)")
        .in("course_id", visibleCourseIds)
        .order("order_index", { ascending: true })
    : { data: [] };

  const modulesCountMap: Record<string, number> = {};
  const lessonsCountMap: Record<string, number> = {};
  const courseLessonsMap: Record<string, string[]> = {};
  const nextLessonMap: Record<string, string> = {};

  // Group modules by course_id to preserve curriculum hierarchy
  const courseModulesMap: Record<string, any[]> = {};
  (modules || []).forEach((m: any) => {
    if (m.course_id) {
      if (!courseModulesMap[m.course_id]) {
        courseModulesMap[m.course_id] = [];
      }
      courseModulesMap[m.course_id].push(m);
    }
  });

  Object.entries(courseModulesMap).forEach(([cId, mods]) => {
    mods.sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
    modulesCountMap[cId] = mods.length;

    const allOrderedLessons: any[] = [];
    mods.forEach(mod => {
      const sortedLessons = [...(mod.lessons || [])].sort(
        (a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)
      );
      allOrderedLessons.push(...sortedLessons);
    });

    lessonsCountMap[cId] = allOrderedLessons.length;
    courseLessonsMap[cId] = allOrderedLessons.map(l => l.id);

    // Identify the student's next unfinished lesson
    const nextUnfinished = allOrderedLessons.find(l => !completedLessonIds.has(l.id));
    if (nextUnfinished) {
      nextLessonMap[cId] = nextUnfinished.id;
    } else if (allOrderedLessons.length > 0) {
      nextLessonMap[cId] = allOrderedLessons[0].id;
    }
  });

  // Calculate accurate progress & next lesson for each enrollment
  const enrichedEnrollments = (enrollments || []).map((e: any) => {
    const courseId = e.course_id;
    const lessonIds = courseLessonsMap[courseId] || [];
    let progress = typeof e.progress_percentage === "number" ? e.progress_percentage : 0;
    if (lessonIds.length > 0) {
      const completedCount = lessonIds.filter(id => completedLessonIds.has(id)).length;
      progress = Math.round((completedCount / lessonIds.length) * 100);
    }
    return {
      ...e,
      progress_percentage: progress,
      next_lesson_id: nextLessonMap[courseId] || null
    };
  });

  return (
    <CoursesClient
      initialEnrollments={enrichedEnrollments || []}
      allCourses={allCourses || []}
      modulesCountMap={modulesCountMap}
      lessonsCountMap={lessonsCountMap}
      studentId={studentId}
    />
  );
}

