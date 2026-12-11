import { NextResponse } from "next/server";
import {
  LIGHT_LESSON_COLUMNS,
  requireAuthenticatedStudent,
  verifyStudentEnrolledInCourse,
} from "@/lib/curriculum-api-auth";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ courseId: string }> }
) {
  try {
    const auth = await requireAuthenticatedStudent();
    if ("errorResponse" in auth) return auth.errorResponse;

    const { courseId } = await params;
    const { searchParams } = new URL(request.url);
    const tabName = searchParams.get("name") || "";

    if (!courseId || !tabName) {
      return NextResponse.json({ error: "Missing courseId or tab name" }, { status: 400 });
    }

    const { userId, supabase } = auth;
    const enrollmentCheck = await verifyStudentEnrolledInCourse(supabase, userId, courseId);
    if (enrollmentCheck.errorResponse) return enrollmentCheck.errorResponse;

    if (tabName === "resources") {
      const { data, error } = await supabase
        .from("materials")
        .select("*")
        .eq("course_id", courseId)
        .eq("is_published", true);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ tab: "resources", materials: data || [] });
    }

    if (tabName === "series") {
      // Load light lesson metadata + chapters for this course only when Series / Search is used
      const { data: modules, error: modErr } = await supabase
        .from("lms_modules")
        .select(`id, course_id, title, order_index, batches, lessons (${LIGHT_LESSON_COLUMNS})`)
        .eq("course_id", courseId)
        .order("order_index", { ascending: true });

      if (modErr) return NextResponse.json({ error: modErr.message }, { status: 500 });

      const moduleIds = (modules || []).map((m: any) => m.id);
      let chapters: any[] = [];
      if (moduleIds.length > 0) {
        const { data: chData } = await supabase
          .from("lms_chapters")
          .select("id, module_id, title, order_index, batches")
          .in("module_id", moduleIds)
          .order("order_index", { ascending: true });
        chapters = chData || [];
      }

      return NextResponse.json({
        tab: "series",
        modules: modules || [],
        chapters,
      });
    }

    if (tabName === "overview") {
      const [assignmentsRes, submissionsRes] = await Promise.all([
        supabase.from("assignments").select("id").eq("course_id", courseId),
        supabase.from("submissions").select("assignment_id").eq("student_id", userId),
      ]);

      return NextResponse.json({
        tab: "overview",
        assignmentsCount: assignmentsRes.data?.length || 0,
        completedAssignmentsCount: submissionsRes.data?.length || 0,
      });
    }

    if (tabName === "tests") {
      const { data, error } = await supabase
        .from("tests")
        .select("*")
        .eq("course_id", courseId)
        .eq("is_published", true);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ tab: "tests", tests: data || [] });
    }

    if (tabName === "schedules") {
      const { data, error } = await supabase
        .from("schedules")
        .select("title, batch, type, date, start_time")
        .eq("course_id", courseId);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ tab: "schedules", schedules: data || [] });
    }

    return NextResponse.json({ error: "Unsupported tab" }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to load tab data" },
      { status: 500 }
    );
  }
}
