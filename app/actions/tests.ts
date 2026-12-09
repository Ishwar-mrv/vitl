"use server";

import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import { getActiveStudentSession } from "@/lib/auth-session";
import { dispatchAdminNotification } from "@/lib/admin-notifications";

export async function notifyAdminOnTestComplete(data: {
  studentId?: string;
  testId?: string;
  testTitle: string;
  score: number;
  totalQuestions: number;
}) {
  try {
    const session = await getActiveStudentSession();
    if (!session) {
      return { success: false, error: "Unauthorized" };
    }

    if (!data.testId) {
      return { success: false, error: "Verified testId is required" };
    }

    const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createAdminSupabaseClient()
      : createPublicSupabaseClient();

    // Verify real test result from database instead of trusting client score
    const { data: verifiedResult } = await supabase
      .from("test_results")
      .select("score, total_questions, tests(title)")
      .eq("student_id", session.id)
      .eq("test_id", data.testId)
      .maybeSingle();

    if (!verifiedResult) {
      return { success: false, error: "Verified test result not found" };
    }

    const studentName = session.name || "Student";
    const testRelation = verifiedResult.tests as { title?: string } | null;
    const safeTitle = String(testRelation?.title || data.testTitle || "Test")
      .replace(/[\r\n]+/g, " ")
      .trim()
      .slice(0, 150);
    const totalQuestions = Math.max(0, Math.floor(Number(verifiedResult.total_questions) || 0));
    const score = Math.max(0, Math.floor(Number(verifiedResult.score) || 0));
    const percentage = totalQuestions > 0 ? Math.round((score / totalQuestions) * 100) : 0;

    const ok = await dispatchAdminNotification({
      title: "Naya Test Result 🏆",
      message: `${studentName} ne "${safeTitle}" complete kiya (Score: ${score}/${totalQuestions}, ${percentage}%).`,
      type: "test_result",
    });

    return { success: ok };
  } catch (err) {
    console.error("[notifyAdminOnTestComplete] Error:", err);
    return { success: false };
  }
}

