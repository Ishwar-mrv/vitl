"use server";

import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import { getActiveStudentSession } from "@/lib/auth-session";
import { dispatchAdminNotification } from "@/lib/admin-notifications";

export async function notifyAdminOnSubmission(data: {
  studentId?: string;
  assignmentTitle: string;
  assignmentId?: string;
  lessonId?: string;
}) {
  try {
    const session = await getActiveStudentSession();
    if (!session) {
      return { success: false, error: "Unauthorized" };
    }

    const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createAdminSupabaseClient()
      : createPublicSupabaseClient();

    let query = supabase
      .from("submissions")
      .select("id")
      .eq("student_id", session.id);

    if (data.assignmentId) {
      query = query.eq("assignment_id", data.assignmentId);
    } else if (data.lessonId) {
      query = query.eq("lesson_id", data.lessonId);
    } else {
      return { success: false, error: "Verified submission target required" };
    }

    const { data: verifiedSubmission } = await query.maybeSingle();
    if (!verifiedSubmission) {
      return { success: false, error: "Verified submission not found" };
    }

    const studentName = session.name || "Student";
    const safeTitle = String(data.assignmentTitle || "Assignment")
      .replace(/[\r\n]+/g, " ")
      .trim()
      .slice(0, 150);

    const ok = await dispatchAdminNotification({
      title: "Nayi Assignment Submission 📥",
      message: `${studentName} ne "${safeTitle}" submit kiya.`,
      type: "assignment_submission",
    });

    return { success: ok };
  } catch (err) {
    console.error("[notifyAdminOnSubmission] Error:", err);
    return { success: false };
  }
}

