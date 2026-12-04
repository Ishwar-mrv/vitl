import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { 
  FileText, 
  Video, 
  Download, 
  ExternalLink,
  Search,
  BookOpen
} from "lucide-react";
import { verifyToken } from "@/lib/auth-custom";
import { createPublicSupabaseClient } from "@/lib/supabase-server";
import MaterialsClient from "./MaterialsClient";
import { ScreenHeader } from "@/components/ui/MobilePrimitives";
import { pluralize } from "@/lib/ui-helpers";

export default async function MaterialsPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("vision_learn_session")?.value;

  if (!token) redirect("/login");

  const payload = await verifyToken(token);
  if (!payload) redirect("/login");

  const supabase = createPublicSupabaseClient();

  // 1. Get Student Batch & Enrollments
  const { data: student } = await supabase
    .from("students")
    .select("batch")
    .eq("id", payload.id)
    .single();

  const { data: enrollments } = await supabase
    .from("enrollments")
    .select("course_id, batch")
    .eq("student_id", payload.id);

  const activeBatch = (student?.batch || enrollments?.[0]?.batch || "").trim().toLowerCase();
  const courseIds = enrollments?.map(e => e.course_id).filter(Boolean) || [];

  // 2. Fetch ALL Schedules for these courses (to filter on client)
  const schedules = courseIds.length > 0 ? (await supabase
    .from("schedules")
    .select("*")
    .in("course_id", courseIds)).data : [];

  const materials = courseIds.length > 0 ? (await supabase
    .from("materials")
    .select(`
      *,
      courses(title)
    `)
    .in("course_id", courseIds)
    .order("created_at", { ascending: false })).data : [];

  const count = materials?.length || 0;

  return (
    <div className="max-w-4xl mx-auto space-y-4 animate-in fade-in duration-200">
      <ScreenHeader
        title="Notes & Materials"
        subtitle="Download module notes, cheatsheets & guides"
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

