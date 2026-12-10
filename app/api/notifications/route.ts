import { NextResponse } from "next/server";
import { getActiveStudentSession } from "@/lib/auth-session";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import { getServerVapidConfig, sendWebPushToUsers } from "@/lib/push-server";

function getDbClient() {
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "");
  if (serviceKey && !serviceKey.startsWith("sb_publishable_")) {
    return createAdminSupabaseClient();
  }
  if (serviceKey.startsWith("sb_publishable_")) {
    console.warn("[notifications] SUPABASE_SERVICE_ROLE_KEY is a publishable key, not a secret/service_role key.");
  }
  return createPublicSupabaseClient();
}

interface StoredPushPayload {
  endpoint: string;
  expirationTime?: number | null;
  keys?: { p256dh?: string; auth?: string };
  [key: string]: unknown;
}

interface StoredPushSubRow {
  id?: string;
  user_id?: string;
  subscription?: StoredPushPayload | null;
}

async function saveStudentPushSubscription(
  supabase: ReturnType<typeof createPublicSupabaseClient>,
  userId: string,
  subscription: StoredPushPayload
): Promise<{ errorMessage: string | null }> {
  // Remove stale rows for other students sharing the same browser/device endpoint
  try {
    await supabase
      .from("push_subscriptions")
      .delete()
      .eq("subscription->>endpoint", subscription.endpoint)
      .neq("user_id", userId);
  } catch {
    // Fallback if JSON path operator isn't supported
  }

  const { data: existingRows, error: fetchError } = await supabase
    .from("push_subscriptions")
    .select("id, subscription")
    .eq("user_id", userId);

  if (fetchError) {
    if (fetchError.message?.toLowerCase().includes("invalid api key")) {
      return {
        errorMessage:
          "Supabase rejected SUPABASE_SERVICE_ROLE_KEY (Invalid API key). Copy the Legacy service_role key (eyJhbGci...) or active sb_secret_ key for this project without quotes or spaces.",
      };
    }
    return { errorMessage: fetchError.message };
  }

  const rows = (existingRows || []) as StoredPushSubRow[];
  const matching = rows.filter(
    (row) => row.subscription?.endpoint === subscription.endpoint
  );

  const exactMatch = matching.find(
    (row) =>
      row.subscription?.keys?.p256dh === subscription.keys?.p256dh &&
      row.subscription?.keys?.auth === subscription.keys?.auth
  );

  if (exactMatch) {
    // Clean any accidental duplicate rows for the same endpoint
    const extras = matching.filter((row) => row !== exactMatch);
    for (const extra of extras) {
      if (extra.id) {
        await supabase.from("push_subscriptions").delete().eq("id", extra.id).eq("user_id", userId);
      }
    }
    return { errorMessage: null };
  }

  // Delete older rows with same endpoint before inserting refreshed keys
  for (const stale of matching) {
    if (stale.id) {
      await supabase.from("push_subscriptions").delete().eq("id", stale.id).eq("user_id", userId);
    } else if (stale.subscription) {
      await supabase
        .from("push_subscriptions")
        .delete()
        .match({ user_id: userId, subscription: stale.subscription });
    }
  }

  const { error: insertError } = await supabase
    .from("push_subscriptions")
    .insert({ user_id: userId, subscription });

  if (insertError) {
    const isRls =
      insertError.code === "42501" ||
      insertError.message?.toLowerCase().includes("row-level security");
    if (isRls) {
      console.error("[notifications] RLS blocked push_subscriptions insert. Ensure SUPABASE_SERVICE_ROLE_KEY is set to a secret/service_role key.");
      return {
        errorMessage:
          "Push subscription could not be saved due to server database permissions (verify SUPABASE_SERVICE_ROLE_KEY).",
      };
    }
    return { errorMessage: insertError.message };
  }

  return { errorMessage: null };
}

async function fetchUnreadCount(
  supabase: ReturnType<typeof createPublicSupabaseClient>,
  userId: string
): Promise<number> {
  const { count } = await supabase
    .from("user_notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("is_read", false);
  return count || 0;
}

export async function GET(request: Request) {
  try {
    const session = await getActiveStudentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const pushStatusOnly = searchParams.get("pushStatus") === "1";
    const countOnly = searchParams.get("countOnly") === "1";
    const filter = searchParams.get("filter") === "unread" ? "unread" : "all";
    const queryStr = searchParams.get("q")?.trim().toLowerCase() || "";
    const parsedLimit = Number.parseInt(searchParams.get("limit") || "50", 10);
    const parsedOffset = Number.parseInt(searchParams.get("offset") || "0", 10);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 200) : 50;
    const offset = Number.isFinite(parsedOffset) ? Math.max(parsedOffset, 0) : 0;

    const supabase = getDbClient();

    if (pushStatusOnly) {
      const { publicKey, privateKey } = getServerVapidConfig();
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
      const { count } = await supabase
        .from("push_subscriptions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", session.id);

      return NextResponse.json({
        serverSubscriptionCount: count || 0,
        hasVapidPublicKey: Boolean(publicKey),
        hasVapidPrivateKey: Boolean(privateKey),
        hasServiceRoleKey: Boolean(serviceKey && !serviceKey.startsWith("sb_publishable_")),
      });
    }

    const unreadCount = await fetchUnreadCount(supabase, session.id);

    if (countOnly) {
      return NextResponse.json({ unreadCount });
    }

    if (queryStr) {
      const { data: recentRows, error } = await supabase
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
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      const matched = (recentRows || [])
        .filter((row: { notifications?: { title?: string; message?: string } | Array<{ title?: string; message?: string }> | null }) => {
          const notif = Array.isArray(row.notifications)
            ? row.notifications[0]
            : row.notifications;
          return (
            Boolean(notif?.title?.toLowerCase().includes(queryStr)) ||
            Boolean(notif?.message?.toLowerCase().includes(queryStr))
          );
        })
        .slice(0, limit);

      return NextResponse.json({
        notifications: matched,
        unreadCount,
        total: matched.length,
        hasMore: false,
      });
    }

    let listQuery = supabase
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
      .range(offset, offset + limit - 1);

    if (filter === "unread") {
      listQuery = listQuery.eq("is_read", false);
    }

    const { data, count, error } = await listQuery;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const total = count ?? (data?.length || 0);
    return NextResponse.json({
      notifications: data || [],
      unreadCount,
      total,
      hasMore: offset + (data?.length || 0) < total,
    });
  } catch {
    return NextResponse.json({ error: "Failed to load notifications" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getActiveStudentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action")?.trim();
    const supabase = getDbClient();

    if (action === "test") {
      const result = await sendWebPushToUsers(supabase, [session.id], {
        title: "Vision Learn Test Notification 🔔",
        body: "System notification bar push alerts sahi kaam kar rahe hain!",
        url: "/notifications",
        type: "info",
        tag: `vision-test-${Date.now()}`,
      });
      return NextResponse.json(
        {
          success: result.deliveredCount > 0,
          ...result,
        },
        { status: result.deliveredCount > 0 ? 200 : 422 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const { subscription } = body as { subscription?: unknown };

    if (!subscription || typeof subscription !== "object" || Array.isArray(subscription)) {
      return NextResponse.json({ error: "Invalid push subscription" }, { status: 400 });
    }

    const subRecord = subscription as StoredPushPayload;
    if (typeof subRecord.endpoint !== "string" || !subRecord.endpoint.startsWith("https://")) {
      return NextResponse.json({ error: "Invalid subscription endpoint" }, { status: 400 });
    }

    const { errorMessage } = await saveStudentPushSubscription(supabase, session.id, subRecord);

    if (errorMessage) {
      return NextResponse.json({ error: errorMessage }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to save push subscription" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getActiveStudentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { id, markAll } = body as { id?: unknown; markAll?: unknown };

    const supabase = getDbClient();
    const readAt = new Date().toISOString();

    if (markAll === true) {
      const { error } = await supabase
        .from("user_notifications")
        .update({ is_read: true, read_at: readAt })
        .eq("user_id", session.id)
        .eq("is_read", false);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ success: true, unreadCount: 0 });
    }

    if (typeof id !== "string" || !id.trim()) {
      return NextResponse.json({ error: "Missing notification id" }, { status: 400 });
    }

    const { error } = await supabase
      .from("user_notifications")
      .update({ is_read: true, read_at: readAt })
      .eq("id", id.trim())
      .eq("user_id", session.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const unreadCount = await fetchUnreadCount(supabase, session.id);
    return NextResponse.json({ success: true, unreadCount });
  } catch {
    return NextResponse.json({ error: "Failed to update notification" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getActiveStudentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type")?.trim();
    const supabase = getDbClient();

    if (type === "push") {
      const endpoint = searchParams.get("endpoint")?.trim();
      if (endpoint) {
        const { data: rows } = await supabase
          .from("push_subscriptions")
          .select("id, subscription")
          .eq("user_id", session.id);

        const matchingRows = (rows || []).filter(
          (row: { subscription?: { endpoint?: string } | null }) =>
            row.subscription?.endpoint === endpoint
        );

        await Promise.all(
          matchingRows.map((row: { id?: string; subscription?: unknown }) =>
            row.id
              ? supabase.from("push_subscriptions").delete().eq("id", row.id).eq("user_id", session.id)
              : supabase
                  .from("push_subscriptions")
                  .delete()
                  .match({ user_id: session.id, subscription: row.subscription })
          )
        );
      } else {
        await supabase.from("push_subscriptions").delete().eq("user_id", session.id);
      }
      return NextResponse.json({ success: true });
    }

    const id = searchParams.get("id")?.trim();

    if (!id) {
      return NextResponse.json({ error: "Missing notification id" }, { status: 400 });
    }

    const { error } = await supabase
      .from("user_notifications")
      .delete()
      .eq("id", id)
      .eq("user_id", session.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const unreadCount = await fetchUnreadCount(supabase, session.id);
    return NextResponse.json({ success: true, unreadCount });
  } catch {
    return NextResponse.json({ error: "Failed to delete notification" }, { status: 500 });
  }
}
