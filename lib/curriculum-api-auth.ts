import { NextResponse } from "next/server";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import { getActiveStudentSession } from "@/lib/auth-session";

export const LIGHT_LESSON_COLUMNS =
  "id, title, order_index, chapter_id, module_id, batches, type, lesson_type, duration, duration_mins";

export const FULL_LESSON_COLUMNS =
  "id, title, order_index, chapter_id, module_id, batches, type, lesson_type, duration, duration_mins, notes_content, content_url";

export async function requireAuthenticatedStudent() {
  const session = await getActiveStudentSession();

  if (!session) {
    return {
      errorResponse: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    } as const;
  }

  return {
    userId: session.id,
    supabase: process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createAdminSupabaseClient()
      : createPublicSupabaseClient(),
  } as const;
}

export async function verifyStudentEnrolledInCourse(
  supabase: ReturnType<typeof createPublicSupabaseClient>,
  userId: string,
  courseId: string
): Promise<{ enrolled: boolean; errorResponse?: NextResponse }> {
  const { data, error } = await supabase
    .from("enrollments")
    .select("id")
    .eq("student_id", userId)
    .eq("course_id", courseId)
    .limit(1)
    .maybeSingle();

  if (error) {
    return {
      enrolled: false,
      errorResponse: NextResponse.json({ error: error.message }, { status: 500 }),
    };
  }

  if (!data) {
    return {
      enrolled: false,
      errorResponse: NextResponse.json(
        { error: "Forbidden: not enrolled in this course" },
        { status: 403 }
      ),
    };
  }

  return { enrolled: true };
}
