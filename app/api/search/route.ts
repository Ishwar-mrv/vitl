import { NextResponse } from "next/server";
import { getActiveStudentSession } from "@/lib/auth-session";
import { createAdminSupabaseClient } from "@/lib/supabase-server";

export async function GET(request: Request) {
  try {
    const session = await getActiveStudentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const rawQuery = (searchParams.get("q") || "").trim();
    if (rawQuery.length < 2) {
      return NextResponse.json({
        courses: [],
        lessons: [],
        materials: [],
        tests: [],
        notifications: [],
      });
    }

    const escaped = rawQuery.slice(0, 80).replace(/[%_\\]/g, "\\$&");
    const likePattern = `%${escaped}%`;
    const supabase = createAdminSupabaseClient();

    const { data: enrollments, error: enrollErr } = await supabase
      .from("enrollments")
      .select("course_id")
      .eq("student_id", session.id);

    if (enrollErr) {
      return NextResponse.json({ error: enrollErr.message }, { status: 500 });
    }

    const enrolledCourseIds = (enrollments || [])
      .map((e: { course_id?: string | null }) => e.course_id)
      .filter((id): id is string => Boolean(id));

    const notifQuery = supabase
      .from("user_notifications")
      .select("id, notifications(title, message)")
      .eq("user_id", session.id)
      .order("created_at", { ascending: false })
      .limit(20);

    if (enrolledCourseIds.length === 0) {
      const notifRes = await notifQuery;
      const lowerQ = rawQuery.toLowerCase();
      const filteredNotifications = (notifRes.data || [])
        .filter((un: Record<string, unknown>) => {
          const n = Array.isArray(un.notifications) ? un.notifications[0] : un.notifications;
          const title = String((n as { title?: string } | null)?.title || "").toLowerCase();
          const msg = String((n as { message?: string } | null)?.message || "").toLowerCase();
          return title.includes(lowerQ) || msg.includes(lowerQ);
        })
        .slice(0, 3)
        .map((un: Record<string, unknown>) => {
          const n = Array.isArray(un.notifications) ? un.notifications[0] : un.notifications;
          return {
            id: un.id,
            title: (n as { title?: string } | null)?.title,
            message: (n as { message?: string } | null)?.message,
          };
        });

      return NextResponse.json({
        courses: [],
        lessons: [],
        materials: [],
        tests: [],
        notifications: filteredNotifications,
      });
    }

    const [coursesRes, lessonsRes, materialsRes, testsRes, notifRes, schedulesRes] =
      await Promise.all([
        supabase
          .from("courses")
          .select("id, title, course_code")
          .in("id", enrolledCourseIds)
          .ilike("title", likePattern)
          .limit(3),
        supabase
          .from("lessons")
          .select("id, title, type, lesson_type")
          .in("course_id", enrolledCourseIds)
          .ilike("title", likePattern)
          .limit(5),
        supabase
          .from("materials")
          .select("id, title")
          .in("course_id", enrolledCourseIds)
          .eq("is_published", true)
          .ilike("title", likePattern)
          .limit(5),
        supabase
          .from("tests")
          .select("id, title")
          .in("course_id", enrolledCourseIds)
          .eq("is_published", true)
          .ilike("title", likePattern)
          .limit(5),
        notifQuery,
        supabase
          .from("schedules")
          .select("title, date, start_time")
          .in("course_id", enrolledCourseIds),
      ]);

    const lowerQ = rawQuery.toLowerCase();
    const filteredNotifications = (notifRes.data || [])
      .filter((un: Record<string, unknown>) => {
        const n = Array.isArray(un.notifications) ? un.notifications[0] : un.notifications;
        const title = String((n as { title?: string } | null)?.title || "").toLowerCase();
        const msg = String((n as { message?: string } | null)?.message || "").toLowerCase();
        return title.includes(lowerQ) || msg.includes(lowerQ);
      })
      .slice(0, 3)
      .map((un: Record<string, unknown>) => {
        const n = Array.isArray(un.notifications) ? un.notifications[0] : un.notifications;
        return {
          id: un.id,
          title: (n as { title?: string } | null)?.title,
          message: (n as { message?: string } | null)?.message,
        };
      });

    const schedulesList = schedulesRes.data || [];
    const checkIsLessonLocked = (lessonTitle: string) => {
      const normalize = (str: string) => str.toLowerCase().replace(/[^a-z0-9]/g, "").trim();
      const lTitle = normalize(lessonTitle);
      const schedule = schedulesList.find((st: { title?: string | null }) =>
        normalize(st.title || "").includes(lTitle)
      );
      if (!schedule) return true;
      try {
        const now = new Date();
        const schedDate = new Date(schedule.date);
        const schedTime = schedule.start_time || "00:00";
        const [sh, sm] = schedTime.split(":");
        schedDate.setHours(parseInt(sh, 10), parseInt(sm, 10), 0);
        return now < schedDate;
      } catch {
        return true;
      }
    };

    return NextResponse.json({
      courses: coursesRes.data || [],
      lessons: (lessonsRes.data || []).map((l: { id: string; title: string; type?: string; lesson_type?: string }) => ({
        ...l,
        isLocked: checkIsLessonLocked(l.title),
      })),
      materials: materialsRes.data || [],
      tests: testsRes.data || [],
      notifications: filteredNotifications,
    });
  } catch {
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}
