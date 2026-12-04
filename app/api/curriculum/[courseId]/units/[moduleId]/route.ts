import { NextResponse } from "next/server";
import { LIGHT_LESSON_COLUMNS, requireAuthenticatedStudent } from "@/lib/curriculum-api-auth";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ courseId: string; moduleId: string }> }
) {
  try {
    const auth = await requireAuthenticatedStudent();
    if ("errorResponse" in auth) return auth.errorResponse;

    const { courseId, moduleId } = await params;
    if (!courseId || !moduleId) {
      return NextResponse.json({ error: "Missing courseId or moduleId" }, { status: 400 });
    }

    const { supabase } = auth;

    // Verify module belongs to this course
    const { data: moduleRow, error: modErr } = await supabase
      .from("lms_modules")
      .select("id, course_id")
      .eq("id", moduleId)
      .eq("course_id", courseId)
      .maybeSingle();

    if (modErr) {
      return NextResponse.json({ error: modErr.message }, { status: 500 });
    }
    if (!moduleRow) {
      return NextResponse.json({ error: "Unit not found" }, { status: 404 });
    }

    const [chaptersRes, chapterLessonRefsRes, uncategorizedRes] = await Promise.all([
      supabase
        .from("lms_chapters")
        .select("id, module_id, title, order_index, batches")
        .eq("module_id", moduleId)
        .order("order_index", { ascending: true }),
      supabase
        .from("lessons")
        .select("id, chapter_id")
        .eq("module_id", moduleId)
        .not("chapter_id", "is", null),
      supabase
        .from("lessons")
        .select(LIGHT_LESSON_COLUMNS)
        .eq("module_id", moduleId)
        .is("chapter_id", null)
        .order("order_index", { ascending: true }),
    ]);

    if (chaptersRes.error) {
      return NextResponse.json({ error: chaptersRes.error.message }, { status: 500 });
    }

    const countByChapter: Record<string, number> = {};
    (chapterLessonRefsRes.data || []).forEach((row: any) => {
      if (row.chapter_id) {
        countByChapter[row.chapter_id] = (countByChapter[row.chapter_id] || 0) + 1;
      }
    });

    const chapters = (chaptersRes.data || []).map((ch: any) => ({
      ...ch,
      lesson_count: countByChapter[ch.id] || 0,
    }));

    return NextResponse.json({
      moduleId,
      courseId,
      chapters,
      uncategorizedLessons: uncategorizedRes.data || [],
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to load unit chapters" },
      { status: 500 }
    );
  }
}
