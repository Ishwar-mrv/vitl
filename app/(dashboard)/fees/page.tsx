import { redirect } from "next/navigation";
import { getActiveStudentSession } from "@/lib/auth-session";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import { getStudentLayoutContext } from "@/lib/students-store";
import { StudentFeesClient } from "@/components/student/StudentFeesClient";

export default async function StudentFeesPage() {
  const session = await getActiveStudentSession();
  if (!session) redirect("/login");

  const layoutCtx = await getStudentLayoutContext(session);
  if (layoutCtx.is_unadmitted) {
    redirect("/dashboard");
  }

  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();

  // 1. Fetch Student Fee Record (ordered by latest)
  const { data: fees } = await supabase
    .from("fees")
    .select(`
      *,
      students (name, student_id, phone, email),
      courses (title),
      installments (*),
      payments (*)
    `)
    .eq("student_id", session.id)
    .order("created_at", { ascending: false });

  const fee = fees && fees.length > 0 ? fees[0] : null;

  return <StudentFeesClient fee={fee} />;
}
