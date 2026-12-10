import { sendNotification, type PushSubscription } from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";

function cleanEnvKey(val?: string): string {
  return (val || "").trim().replace(/^["']|["']$/g, "");
}

export function getServerVapidConfig() {
  const publicKey = cleanEnvKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const privateKey = cleanEnvKey(process.env.VAPID_PRIVATE_KEY);
  return { publicKey, privateKey };
}

export interface WebPushSendResult {
  subscriptionCount: number;
  deliveredCount: number;
  failedCount: number;
  error?: string;
}

/**
 * Dispatches high-urgency Web Push notifications to stored subscriptions for the given user IDs
 * and removes permanently expired (410/404) endpoints.
 */
export async function sendWebPushToUsers(
  supabase: SupabaseClient,
  userIds: string[],
  payload: { title: string; body: string; url?: string; type?: string; tag?: string }
): Promise<WebPushSendResult> {
  const { publicKey, privateKey } = getServerVapidConfig();
  if (!publicKey || !privateKey) {
    return {
      subscriptionCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      error: "VAPID_PRIVATE_KEY or NEXT_PUBLIC_VAPID_PUBLIC_KEY is not configured on server.",
    };
  }

  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { subscriptionCount: 0, deliveredCount: 0, failedCount: 0 };
  }

  const { data: subs, error: loadErr } = await supabase
    .from("push_subscriptions")
    .select("id, user_id, subscription")
    .in("user_id", uniqueIds);

  if (loadErr) {
    return {
      subscriptionCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      error: loadErr.message,
    };
  }

  const rows = (subs || []) as Array<{
    id?: string;
    user_id: string;
    subscription: PushSubscription;
  }>;

  if (rows.length === 0) {
    return {
      subscriptionCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      error: "No push subscription is saved on the server for this account.",
    };
  }

  const bodyJson = JSON.stringify(payload);
  let deliveredCount = 0;
  let failedCount = 0;
  let sampleError: string | undefined;

  await Promise.allSettled(
    rows.map(async (row) => {
      try {
        await sendNotification(row.subscription, bodyJson, {
          TTL: 86400,
          urgency: "high",
          vapidDetails: {
            subject: "mailto:support@visionitinstitute.com",
            publicKey,
            privateKey,
          },
        });
        deliveredCount += 1;
      } catch (err: unknown) {
        failedCount += 1;
        const webpushErr = err as { statusCode?: number; message?: string; body?: string };
        const detail =
          (webpushErr.body && webpushErr.body.trim()) ||
          webpushErr.message ||
          "Push delivery failed";
        if (!sampleError) {
          sampleError = webpushErr.statusCode
            ? `HTTP ${webpushErr.statusCode}: ${detail}`
            : detail;
        }
        if (
          webpushErr.statusCode === 410 ||
          webpushErr.statusCode === 404 ||
          webpushErr.statusCode === 403 ||
          webpushErr.statusCode === 401
        ) {
          if (row.id) {
            await supabase
              .from("push_subscriptions")
              .delete()
              .eq("id", row.id)
              .eq("user_id", row.user_id);
          } else {
            await supabase
              .from("push_subscriptions")
              .delete()
              .match({ user_id: row.user_id, subscription: row.subscription });
          }
        }
      }
    })
  );

  return {
    subscriptionCount: rows.length,
    deliveredCount,
    failedCount,
    error: sampleError,
  };
}
