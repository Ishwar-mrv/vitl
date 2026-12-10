import { setVapidDetails, sendNotification, type PushSubscription } from "web-push";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "./supabase-server";

interface AdminNotificationInput {
  title: string;
  message: string;
  type: string;
  url?: string;
}

let vapidConfigured = false;
function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  try {
    setVapidDetails("mailto:support@visionit.com", publicKey, privateKey);
    vapidConfigured = true;
    return true;
  } catch (err) {
    console.warn("[dispatchAdminNotification] Failed to init VAPID:", err);
    return false;
  }
}

/**
 * Inserts a deduplicated notification record, links it to active non-blocked admins,
 * and dispatches Web Push when VAPID keys are configured.
 */
export async function dispatchAdminNotification(
  input: AdminNotificationInput
): Promise<boolean> {
  try {
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (serviceKey?.startsWith("sb_publishable_")) {
      console.warn("[dispatchAdminNotification] SUPABASE_SERVICE_ROLE_KEY is a publishable key, not a secret/service_role key.");
    }
    const supabase =
      serviceKey && !serviceKey.startsWith("sb_publishable_")
        ? createAdminSupabaseClient()
        : createPublicSupabaseClient();

    const { data: admins } = await supabase
      .from("profiles")
      .select("id, is_blocked")
      .eq("role", "admin");

    const activeAdminIds = (admins || [])
      .filter((a: { id: string; is_blocked?: boolean | null }) => a.id && !a.is_blocked)
      .map((a: { id: string }) => a.id);

    if (activeAdminIds.length === 0) {
      return true;
    }

    // Avoid duplicate notification rows when DB triggers (e.g. trg_submission_notify_admins) already ran
    const dedupCutoff = new Date(Date.now() - 60_000).toISOString();
    const { data: existingRecent } = await supabase
      .from("notifications")
      .select("id")
      .eq("title", input.title)
      .eq("message", input.message)
      .eq("type", input.type)
      .gte("created_at", dedupCutoff)
      .limit(1);

    if (!existingRecent || existingRecent.length === 0) {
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

      const userLinks = activeAdminIds.map((adminId: string) => ({
        user_id: adminId,
        notification_id: notification.id,
        is_read: false,
      }));
      await supabase.from("user_notifications").insert(userLinks);
    }

    // Dispatch Web Push to admins if VAPID keys are available in this runtime
    if (ensureVapidConfigured()) {
      const { data: subs } = await supabase
        .from("push_subscriptions")
        .select("user_id, subscription")
        .in("user_id", activeAdminIds);

      if (subs && subs.length > 0) {
        const pushPayload = JSON.stringify({
          title: input.title,
          body: input.message,
          url: input.url || "/notifications",
          type: input.type,
        });

        await Promise.allSettled(
          subs.map(async (row: { user_id: string; subscription: PushSubscription }) => {
            try {
              await sendNotification(row.subscription, pushPayload);
            } catch (err: unknown) {
              const statusCode = (err as { statusCode?: number })?.statusCode;
              if (statusCode === 410 || statusCode === 404) {
                await supabase
                  .from("push_subscriptions")
                  .delete()
                  .match({ user_id: row.user_id, subscription: row.subscription });
              }
            }
          })
        );
      }
    }

    return true;
  } catch (err) {
    console.warn("[dispatchAdminNotification] Error:", err);
    return false;
  }
}
