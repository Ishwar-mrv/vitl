import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getActiveStudentSession } from "@/lib/auth-session";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import StudentAttendanceClient from "@/app/(dashboard)/attendance/StudentAttendanceClient";
import { AttendanceSkeleton } from "@/components/dashboard/DashboardSkeletons";

export default async function StudentAttendancePage() {
  const session = await getActiveStudentSession();
  if (!session) redirect("/login");

  return (
    <Suspense fallback={<AttendanceSkeleton />}>
      <AttendanceContent userId={session.id} />
    </Suspense>
  );
}

async function AttendanceContent({ userId }: { userId: string }) {
  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();

  // Fetch Attendance Records, Student and Enrollments in parallel
  const [studentRes, enrollmentRes, attendanceRes, batchesRes] = await Promise.all([
    supabase.from("students").select("id, name, batch, status, admission_status").eq("id", userId).single(),
    supabase.from("enrollments").select("course_id, batch, courses(title)").eq("student_id", userId),
    supabase.from("attendance").select("*, courses(title)").eq("student_id", userId).order("date", { ascending: false }),
    supabase.from("batches").select("*")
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
  const attendance = attendanceRes.data || [];
  const batches: any[] = batchesRes.data || [];

  const courseTitle = enrollments[0]?.courses?.title || "Web Development";
  const activeBatch = student?.batch || enrollments[0]?.batch || "WD-2026";
  const matchedBatch = batches.find((b: any) => 
    b.title?.trim().toLowerCase() === activeBatch?.trim().toLowerCase()
  );

  return (
    <StudentAttendanceClient 
      initialRecords={attendance} 
      courseTitle={courseTitle}
      batchName={activeBatch}
      batchTiming={matchedBatch?.timing || "10:00 AM - 11:00 AM"}
      facultyName={matchedBatch?.faculty_name || "Neeraj Sir"}
    />
  );
}
