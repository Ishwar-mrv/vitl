import { redirect } from "next/navigation";
import { getActiveStudentSession } from "@/lib/auth-session";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import AssignmentsClient from "./AssignmentsClient";
import { BookOpen } from "lucide-react";
import { ScreenHeader, EmptyState } from "@/components/ui/MobilePrimitives";
import { pluralize } from "@/lib/ui-helpers";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AssignmentsPage() {
  const session = await getActiveStudentSession();
  if (!session) redirect("/login");

  const studentId = session.id;
  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();

  // 1. Get Student Batch, Enrolled Course IDs & Submissions in parallel
  const [studentRes, enrollmentRes, submissionsRes] = await Promise.all([
    supabase.from("students").select("batch, status, admission_status").eq("id", studentId).single(),
    supabase.from("enrollments").select("course_id, batch").eq("student_id", studentId),
    supabase
      .from("submissions")
      .select("assignment_id, lesson_id, status, content_url, score, feedback, graded_at")
      .eq("student_id", studentId),
  ]);

  const student = studentRes.data;
  const enrollments = enrollmentRes.data || [];
  if (
    enrollments.length === 0 ||
    ["unadmitted", "pending"].includes((student?.admission_status || "").toLowerCase()) ||
    ["unadmitted", "pending"].includes((student?.status || "").toLowerCase())
  ) {
    redirect("/dashboard");
  }
  const submissions = submissionsRes.data || [];
  const courseIds = enrollments.map(e => e.course_id).filter(Boolean);
  const activeBatch = (student?.batch || enrollments[0]?.batch || "").trim();

  // 2. Fetch schedules, batches, task lessons & assignments in ONE parallel batch
  const [schedulesRes, batchesRes, taskLessonsRes, assignmentsRes] = courseIds.length > 0
    ? await Promise.all([
        supabase.from("schedules").select("*").in("course_id", courseIds),
        supabase.from("batches").select("id, title").in("course_id", courseIds),
        supabase
          .from("lessons")
          .select("id, title, course_id, notes_content, assignment_file, lesson_type, type, batches, created_at")
          .in("course_id", courseIds)
          .or("lesson_type.eq.assignment,type.eq.assignment,lesson_type.eq.project,type.eq.project"),
        supabase
          .from("assignments")
          .select("*, courses:courses!assignments_course_id_fkey(title), assignment_courses!inner(course_id)")
          .in("assignment_courses.course_id", courseIds)
          .eq("is_published", true)
          .order("due_date", { ascending: true }),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];

  const schedulesRaw = schedulesRes.data || [];
  const batches = batchesRes.data || [];
  const taskLessons = taskLessonsRes.data || [];
  const assignments = assignmentsRes.data || [];

  const activeBatchLower = activeBatch.toLowerCase();
  const activeBatchMatch = batches.find((b: any) => {
    const title = b.title?.trim().toLowerCase();
    return title && (title.includes(activeBatchLower) || activeBatchLower.includes(title));
  });
  const activeBatchId = activeBatchMatch?.id || null;

  const now = new Date();

  // Filter schedules: batch matches + time has passed (scheduled or live)
  const liveSchedules = (schedulesRaw || []).filter(s => {
    const sBatch = s.batch?.trim().toLowerCase();
    const cleanActive = activeBatchLower;
    const batchMatch = !sBatch || sBatch === "all batches" || sBatch === "all" || !cleanActive || sBatch === cleanActive;
    if (!batchMatch) return false;
    const timeStr = s.start_time || "00:00:00";
    const sDate = new Date(`${s.date}T${timeStr}`);
    return now >= sDate;
  });

  // Assignment and Project type schedules that are now live
  const liveTaskSchedules = liveSchedules.filter(s => {
    const t = (s.type || "").toLowerCase();
    return t === "assignment" || t === "project";
  });

  const normalize = (str: string) => str.toLowerCase().replace(/[^a-z0-9]/g, "").trim();

  // Match curriculum lessons to live schedules
  const scheduledLessons = (taskLessons || []).filter(lesson => {
    // Filter by batches array (if populated)
    if (lesson.batches && lesson.batches.length > 0) {
      if (!activeBatchId || !lesson.batches.includes(activeBatchId)) return false;
    }

    return liveTaskSchedules.some(s => {
      const sTitle = s.title || '';
      const parts = sTitle.split(':');
      const lessonPart = parts[parts.length - 1].trim();
      return normalize(lessonPart) === normalize(lesson.title);
    });
  });

  const filteredTraditionalAssignments = (assignments || []).filter(a => {
    // If it has a batches array, filter by student's batch
    if (a.batches && a.batches.length > 0) {
      const activeBatchLower = activeBatch ? activeBatch.toLowerCase() : "";
      return a.batches.some((b: string) => {
        const bLower = b.trim().toLowerCase();
        return bLower === activeBatchLower || bLower === "all" || bLower === "all batches";
      });
    }

    // If it has NO batches array, check if it's scheduled via legacy batch name
    if (a.batch && a.batch !== "All Batches" && a.batch.trim().toLowerCase() !== "all") {
      const enrollmentForCourse = enrollments.find(e => e.course_id === a.course_id);
      return enrollmentForCourse && enrollmentForCourse.batch === a.batch;
    }

    // If both batches array and legacy batch are empty/null, it is unscheduled and should be hidden!
    return false;
  });

  // 6. Find the matching schedule for each lesson to get due date
  const scheduledLessonsWithSchedule = scheduledLessons.map(lesson => {
    const matchedSchedule = liveTaskSchedules.find(s => {
      const sTitle = s.title || '';
      const parts = sTitle.split(':');
      const lessonPart = parts[parts.length - 1].trim();
      return normalize(lessonPart) === normalize(lesson.title);
    });
    const enrollment = enrollments.find(e => e.course_id === lesson.course_id);
    return {
      ...lesson,
      schedule: matchedSchedule,
      enrollmentBatch: enrollment?.batch,
      source: "lesson" as const
    };
  });

  const traditionalWithSource = filteredTraditionalAssignments.map(a => ({
    ...a,
    source: "assignment" as const
  }));

  const allAssignments = [...traditionalWithSource];

  return (
    <div className="max-w-4xl mx-auto space-y-4 animate-in fade-in duration-200">
      <ScreenHeader
        title="Active Projects"
        backHref="/dashboard"
        rightSlot={
          <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2.5 py-1 rounded-full shrink-0">
            {allAssignments.length} {pluralize(allAssignments.length, "Project")}
          </span>
        }
      />

      {allAssignments.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={24} className="text-indigo-600" />}
          title="No projects available yet"
          description="Your teacher will assign projects and practical tasks here as your batch progresses."
          actionLabel="Explore curriculum"
          actionHref="/curriculum"
        />
      ) : (
        <AssignmentsClient
          initialAssignments={allAssignments}
          initialSubmissions={submissions || []}
          studentId={studentId}
        />
      )}
    </div>
  );
}
