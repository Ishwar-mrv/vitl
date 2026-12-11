import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getActiveStudentSession } from "@/lib/auth-session";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import { getStudentById, stripStudentSecrets } from "@/lib/students-store";
import SettingsClient from "@/components/settings/SettingsClient";
import { ProfilePageSkeleton } from "@/components/dashboard/DashboardSkeletons";

export const metadata = {
  title: "Settings - Vision Learn",
  description: "Manage your account, preferences and learning experience."
};

export default async function SettingsPage() {
  const session = await getActiveStudentSession();
  if (!session) redirect("/login");

  const userId = session.id;
  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();

  // Fetch Student Profile and Enrollments
  const [studentRes, enrollmentRes] = await Promise.all([
    supabase
      .from("students")
      .select(
        "id, student_id, name, phone, email, bio, interests, dob, gender, education, course, photo_url, batch, status, admission_status"
      )
      .eq("id", userId)
      .maybeSingle(),
    supabase.from("enrollments").select(`
      id,
      batch,
      course_id,
      progress_percentage,
      courses(id, title, course_code)
    `).eq("student_id", userId)
  ]);

  const rawStudent = (studentRes.data ?? (await getStudentById(userId))) as Record<
    string,
    unknown
  > | null;
  let student = stripStudentSecrets(rawStudent);

  // Final fallback to session info
  if (!student) {
    student = {
      id: session.id,
      student_id: session.student_id,
      name: session.name,
      status: "active",
      admission_status: "unadmitted",
    };
  }

  const enrollments = enrollmentRes.data || [];
  const mainCourse = enrollments[0]?.courses;

  return (
    <Suspense fallback={<ProfilePageSkeleton />}>
      <SettingsClient 
        student={student} 
        enrollments={enrollments} 
        course={mainCourse} 
      />
    </Suspense>
  );
}
