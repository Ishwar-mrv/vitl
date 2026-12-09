import { redirect } from "next/navigation";
import { getActiveStudentSession } from "@/lib/auth-session";
import { createPublicSupabaseClient } from "@/lib/supabase-server";
import StudentNotificationsClient from "./NotificationsClient";

export const metadata = {
  title: "Notifications - Vision Learn",
  description: "Official notifications, announcements and updates from Vision Institute."
};

export default async function StudentNotificationsPage() {
  const session = await getActiveStudentSession();
  if (!session) redirect("/login");

  const supabase = createPublicSupabaseClient();

  // Fetch user specific notifications
  const { data: userNotifications } = await supabase
    .from("user_notifications")
    .select(`
      id,
      is_read,
      created_at,
      notifications (
        title,
        message,
        type
      )
    `)
    .eq("user_id", session.id)
    .order("created_at", { ascending: false });

  return (
    <div className="max-w-3xl mx-auto space-y-3.5 animate-in fade-in duration-300">
      <StudentNotificationsClient 
        initialData={userNotifications || []} 
        studentId={session.id} 
      />
    </div>
  );
}
