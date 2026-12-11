import { redirect } from "next/navigation";
import { getActiveStudentSession } from "@/lib/auth-session";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import MaterialsClient from "./MaterialsClient";
import { ScreenHeader } from "@/components/ui/MobilePrimitives";
import { pluralize } from "@/lib/ui-helpers";

export default async function MaterialsPage() {
  const session = await getActiveStudentSession();
  if (!session) redirect("/login");

  const studentId = session.id;
  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();

  // 1. Get Student Batch & Enrollments in parallel
  const [studentRes, enrollmentsRes] = await Promise.all([
    supabase
      .from("students")
      .select("batch, status, admission_status")
      .eq("id", studentId)
      .single(),
    supabase
      .from("enrollments")
      .select("course_id, batch")
      .eq("student_id", studentId),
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

  const activeBatch = (student?.batch || enrollments?.[0]?.batch || "").trim().toLowerCase();
  const courseIds = enrollments?.map(e => e.course_id).filter(Boolean) || [];

  // 2. Fetch Schedules & Materials in parallel
  const [schedulesRes, materialsRes] = courseIds.length > 0
    ? await Promise.all([
        supabase
          .from("schedules")
          .select("*")
          .in("course_id", courseIds),
        supabase
          .from("materials")
          .select(`
            *,
            courses(title)
          `)
          .in("course_id", courseIds)
          .order("created_at", { ascending: false }),
      ])
    : [{ data: [] }, { data: [] }];

  const schedules = schedulesRes.data || [];
  const materials = materialsRes.data || [];
  const count = materials.length;

  return (
    <div className="max-w-4xl mx-auto space-y-4 animate-in fade-in duration-200">
      <ScreenHeader
        title="Notes & Materials"
        backHref="/dashboard"
        rightSlot={
          <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2.5 py-1 rounded-full shrink-0">
            {count} {pluralize(count, "File")}
          </span>
        }
      />

      <MaterialsClient 
        initialMaterials={materials || []} 
        schedules={schedules || []} 
        activeBatch={activeBatch}
      />
    </div>
  );
}

