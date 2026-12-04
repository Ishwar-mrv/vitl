import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth-custom";
import { createPublicSupabaseClient } from "@/lib/supabase-server";

export const LIGHT_LESSON_COLUMNS =
  "id, title, order_index, chapter_id, module_id, batches, type, lesson_type, duration, duration_mins";

export const FULL_LESSON_COLUMNS =
  "id, title, order_index, chapter_id, module_id, batches, type, lesson_type, duration, duration_mins, notes_content, content_url";

export async function requireAuthenticatedStudent() {
  const cookieStore = await cookies();
  const token = cookieStore.get("vision_learn_session")?.value;

  if (!token) {
    return {
      errorResponse: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    } as const;
  }

  const payload = await verifyToken(token);
  if (!payload) {
    return {
      errorResponse: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    } as const;
  }

  return {
    userId: payload.id,
    supabase: createPublicSupabaseClient(),
  } as const;
}
