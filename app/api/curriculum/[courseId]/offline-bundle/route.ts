import { NextResponse } from "next/server";
import {
  FULL_LESSON_COLUMNS,
  requireAuthenticatedStudent,
  verifyStudentEnrolledInCourse,
} from "@/lib/curriculum-api-auth";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ courseId: string }> }
) {
  try {
    const auth = await requireAuthenticatedStudent();
    if ("errorResponse" in auth) return auth.errorResponse;

    const { courseId } = await params;
    if (!courseId) {
      return NextResponse.json({ error: "Missing courseId" }, { status: 400 });
    }

    const enrollCheck = await verifyStudentEnrolledInCourse(
      auth.supabase,
      auth.userId,
      courseId
    );
    if (enrollCheck.errorResponse) return enrollCheck.errorResponse;

    const { data: modules, error } = await auth.supabase
      .from("lms_modules")
      .select(`id, title, lessons(${FULL_LESSON_COLUMNS})`)
      .eq("course_id", courseId)
      .order("order_index", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ modules: modules || [] });
  } catch {
    return NextResponse.json({ error: "Failed to download offline bundle" }, { status: 500 });
  }
}
