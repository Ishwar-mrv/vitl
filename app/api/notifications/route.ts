import { NextResponse } from "next/server";
import { getActiveStudentSession } from "@/lib/auth-session";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";

function getDbClient() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();
}

export async function POST(request: Request) {
  try {
    const session = await getActiveStudentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { subscription } = body as { subscription?: unknown };

    if (!subscription || typeof subscription !== "object" || Array.isArray(subscription)) {
      return NextResponse.json({ error: "Invalid push subscription" }, { status: 400 });
    }

    const subRecord = subscription as { endpoint?: unknown };
    if (typeof subRecord.endpoint !== "string" || !subRecord.endpoint.startsWith("https://")) {
      return NextResponse.json({ error: "Invalid subscription endpoint" }, { status: 400 });
    }

    const supabase = getDbClient();
    const { error } = await supabase
      .from("push_subscriptions")
      .upsert(
        {
          user_id: session.id,
          subscription,
        },
        { onConflict: "user_id,subscription" }
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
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
      return NextResponse.json({ success: true });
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

    return NextResponse.json({ success: true });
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
    const id = searchParams.get("id")?.trim();

    if (!id) {
      return NextResponse.json({ error: "Missing notification id" }, { status: 400 });
    }

    const supabase = getDbClient();
    const { error } = await supabase
      .from("user_notifications")
      .delete()
      .eq("id", id)
      .eq("user_id", session.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete notification" }, { status: 500 });
  }
}
