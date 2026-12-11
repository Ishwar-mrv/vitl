import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getActiveStudentSession } from "@/lib/auth-session";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import { CurriculumClient } from "@/components/student/CurriculumClient";
import { CurriculumSkeleton } from "@/components/dashboard/DashboardSkeletons";
import {
  getHighlightDatesSet,
  getMatchingScheduleForLesson,
  isAssignedToBatch,
  resolveActiveBatchId,
} from "@/lib/schedule-filter";
 
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function CurriculumPage({
  searchParams,
}: {
  searchParams: Promise<{ course?: string; tab?: string }>;
}) {
  const session = await getActiveStudentSession();
  if (!session) redirect("/login");

  const params = await searchParams;

  return (
    <div className="animate-in fade-in duration-500">
      <Suspense fallback={<CurriculumSkeleton />}>
        <CurriculumContent userId={session.id} requestedCourseId={params.course} />
      </Suspense>
    </div>
  );
}

async function CurriculumContent({ 
  userId, 
  requestedCourseId 
}: { 
  userId: string; 
  requestedCourseId?: string;
}) {
  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();

  // 1. Fetch Student & Enrollments in parallel
  const [studentRes, enrollmentsRes] = await Promise.all([
    supabase.from("students").select("batch, status, admission_status").eq("id", userId).single(),
    supabase.from("enrollments").select("course_id, batch").eq("student_id", userId)
  ]);

  const student = studentRes.data;
  const enrollments = enrollmentsRes.data || [];
  if (
    enrollments.length === 0 ||
    ["unadmitted", "pending"].includes((student?.admission_status || "").toLowerCase()) ||
    ["unadmitted", "pending"].includes((student?.status || "").toLowerCase())
  ) {
    redirect("/dashboard");
  }

  // Match requested course (must belong to student's enrollments) or default to first enrollment
  const selectedEnrollment = requestedCourseId
    ? enrollments.find((e: any) => e.course_id === requestedCourseId)
    : enrollments[0];

  if (requestedCourseId && !selectedEnrollment) {
    return (
      <div className="space-y-6">
        <section>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mb-1">My Classes</h1>
          <p className="text-sm text-slate-500 font-medium">
            You are not enrolled in this course.
          </p>
        </section>
      </div>
    );
  }

  const courseId = selectedEnrollment?.course_id || enrollments[0]?.course_id;

  if (!courseId) {
    return (
      <div className="space-y-6">
        <section>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mb-1">My Classes</h1>
          <p className="text-sm text-slate-500 font-medium">No active courses found.</p>
        </section>
      </div>
    );
  }

  const activeBatch = selectedEnrollment?.batch || student?.batch;

  // 2. Slim Initial Load: Fetch ONLY Course shell, Units (Modules) names + lesson IDs for progress, User Progress, Schedules, and Batches
  // Chapters, Lesson lists, Full Lesson content, Tests, Materials, and Assignments are lazy-loaded & cached on demand!
  const [
    courseRes,
    modulesRes,
    progressRes,
    schedulesRes,
    batchesRes,
  ] = await Promise.all([
    supabase
      .from("courses")
      .select("id, title, course_code, duration, learning_format, description, key_features")
      .eq("id", courseId)
      .single(),
    supabase
      .from("lms_modules")
      .select("id, course_id, title, order_index, batches, lessons(id, title, type, lesson_type, batches, chapter_id, order_index)")
      .eq("course_id", courseId)
      .order("order_index"),
    supabase
      .from("user_progress")
      .select("lesson_id")
      .eq("user_id", userId)
      .eq("completed", true),
    supabase
      .from("schedules")
      .select("title, batch, type, date, start_time")
      .eq("course_id", courseId),
    supabase
      .from("batches")
      .select("id, title, timing, course_id")
      .eq("course_id", courseId),
  ]);

  const courseData = courseRes.data;
  const initialProgress = progressRes.data?.map(p => p.lesson_id) || [];
  const rawSchedules = schedulesRes.data || [];
  const batchesData = batchesRes.data || [];
  const activeBatchId = resolveActiveBatchId(activeBatch, batchesData);
  const highlightDates = getHighlightDatesSet(rawSchedules, activeBatch);

  // Only include Units (Modules) that belong to student's batch AND have >= 1 scheduled lesson
  const modulesData = (modulesRes.data || [])
    .filter((m: any) => isAssignedToBatch(m, activeBatchId))
    .map((m: any) => {
      const scheduledLessonIds: string[] = [];
      const recentScheduleRefs: { lesson_id: string; chapter_id: string | null; date: string; start_time?: string }[] = [];

      const sortedModuleLessons = [...(m.lessons || [])].sort(
        (a: any, b: any) => (a.order_index ?? 0) - (b.order_index ?? 0)
      );

      sortedModuleLessons.forEach((l: any) => {
        const match = getMatchingScheduleForLesson(l, rawSchedules, activeBatch, activeBatchId);
        if (!match) return;
        scheduledLessonIds.push(l.id);
        if (match.date && highlightDates.has(match.date)) {
          recentScheduleRefs.push({
            lesson_id: l.id,
            chapter_id: l.chapter_id || null,
            date: match.date,
            start_time: match.start_time,
          });
        }
      });

      return {
        id: m.id,
        course_id: m.course_id,
        title: m.title,
        order_index: m.order_index,
        batches: m.batches,
        lesson_ids: scheduledLessonIds,
        recent_schedule_refs: recentScheduleRefs,
        lessons: [], // Lazy-loaded per unit/chapter on demand
      };
    })
    .filter((m: any) => m.lesson_ids.length > 0);

  // Filter schedules in JS
  const normalizedActiveBatch = activeBatch?.trim().toLowerCase();
  const scheduledItems = rawSchedules.filter(s => {
    const sBatch = s.batch?.trim().toLowerCase();
    const batchMatch = !sBatch || sBatch === "all batches" || sBatch === "all" || !normalizedActiveBatch || sBatch === normalizedActiveBatch;
    return batchMatch;
  });

  return (
    <CurriculumClient 
      initialModules={modulesData} 
      initialProgress={initialProgress} 
      studentId={userId} 
      initialSchedules={scheduledItems}
      initialAllSchedules={rawSchedules}
      initialTests={[]}
      initialMaterials={[]}
      initialBatch={activeBatch}
      initialCourseId={courseId}
      availableBatches={batchesData}
      initialChapters={[]}
      courseInfo={courseData}
      assignmentsCount={0}
      completedAssignmentsCount={0}
      lazyMode={true}
    />
  );
}
