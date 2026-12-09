import { NextResponse } from "next/server";
import { updateStudentPassword } from "@/lib/students-store";
import { getActiveStudentSession } from "@/lib/auth-session";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const session = await getActiveStudentSession();
    if (!session) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const limitCheck = checkRateLimit(`password:${session.id}`, 5, 15 * 60 * 1000);
    if (limitCheck.limited) {
      return NextResponse.json(
        { error: "Too many password change attempts. Please try again later." },
        {
          status: 429,
          headers: {
            "Retry-After": String(
              Math.max(1, Math.ceil((limitCheck.resetTime - Date.now()) / 1000))
            ),
          },
        }
      );
    }

    const body = await request.json();
    const { currentPassword, newPassword } = body || {};

    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      !currentPassword ||
      !newPassword
    ) {
      return NextResponse.json(
        { error: "Current and new passwords are required" },
        { status: 400 }
      );
    }

    if (currentPassword.length > 72) {
      return NextResponse.json(
        { error: "Incorrect current password" },
        { status: 400 }
      );
    }

    if (newPassword.length < 6 || newPassword.length > 72) {
      return NextResponse.json(
        { error: "New password must be between 6 and 72 characters" },
        { status: 400 }
      );
    }

    const result = await updateStudentPassword(session.id, currentPassword, newPassword);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Failed to update password" },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true, message: "Password updated successfully" });
  } catch (error: any) {
    console.error("Password update error:", error);
    return NextResponse.json(
      { error: error?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
