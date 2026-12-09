import { redirect } from "next/navigation";
import { getActiveStudentSession } from "@/lib/auth-session";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import StudentNotificationsClient from "./NotificationsClient";

export const metadata = {
  title: "Notifications - Vision Learn",
  description: "Official notifications, announcements and updates from Vision Institute."
};

const INITIAL_PAGE_SIZE = 50;

export default async function StudentNotificationsPage() {
  const session = await getActiveStudentSession();
  if (!session) redirect("/login");

  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();

  // Fetch initial paginated notifications + unread count in parallel
  const [listRes, unreadRes] = await Promise.all([
    supabase
      .from("user_notifications")
      .select(
        `
        id,
        is_read,
        created_at,
        notifications (
          title,
          message,
          type
        )
      `,
        { count: "exact" }
      )
      .eq("user_id", session.id)
      .order("created_at", { ascending: false })
      .range(0, INITIAL_PAGE_SIZE - 1),
    supabase
      .from("user_notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", session.id)
      .eq("is_read", false),
  ]);

  const rows = listRes.data || [];
  const totalCount = listRes.count ?? rows.length;
  const unreadCount = unreadRes.count ?? rows.filter((r) => !r.is_read).length;

  return (
    <div className="max-w-3xl mx-auto space-y-3.5 animate-in fade-in duration-300">
      <StudentNotificationsClient
        initialData={rows}
        initialTotal={totalCount}
        initialUnreadCount={unreadCount}
        hasMoreInitial={rows.length < totalCount}
        studentId={session.id}
      />
    </div>
  );
}
