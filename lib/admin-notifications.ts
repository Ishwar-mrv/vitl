import { createAdminSupabaseClient, createPublicSupabaseClient } from "./supabase-server";

interface AdminNotificationInput {
  title: string;
  message: string;
  type: string;
}

/**
 * Inserts a notification record and links it to all admin profiles.
 */
export async function dispatchAdminNotification(
  input: AdminNotificationInput
): Promise<boolean> {
  try {
    const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createAdminSupabaseClient()
      : createPublicSupabaseClient();

    const { data: notification, error: notifErr } = await supabase
      .from("notifications")
      .insert({
        title: input.title,
        message: input.message,
        type: input.type,
      })
      .select("id")
      .single();

    if (notifErr || !notification) {
      console.warn("[dispatchAdminNotification] Insert skipped:", notifErr?.message);
      return false;
    }

    const { data: admins } = await supabase
      .from("profiles")
      .select("id")
      .eq("role", "admin");

    if (admins && admins.length > 0) {
      const userLinks = admins.map((a: { id: string }) => ({
        user_id: a.id,
        notification_id: notification.id,
        is_read: false,
      }));
      await supabase.from("user_notifications").insert(userLinks);
    }

    return true;
  } catch (err) {
    console.warn("[dispatchAdminNotification] Error:", err);
    return false;
  }
}
