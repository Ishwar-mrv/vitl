import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createToken } from "@/lib/auth-custom";
import { getStudentForAuth } from "@/lib/students-store";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipLimitCheck = checkRateLimit(`login:ip:${ip}`, 20, 15 * 60 * 1000);

    if (ipLimitCheck.limited) {
      return NextResponse.json(
        { error: "Too many login attempts. Please try again later." },
        {
          status: 429,
          headers: {
            "Retry-After": String(
              Math.max(1, Math.ceil((ipLimitCheck.resetTime - Date.now()) / 1000))
            ),
          },
        }
      );
    }

    const body = await request.json();
    const { studentId, password } = body || {};

    if (
      typeof studentId !== "string" ||
      typeof password !== "string" ||
      !studentId.trim() ||
      !password
    ) {
      return NextResponse.json(
        { error: "Student ID and Password are required." },
        { status: 400 }
      );
    }

    const trimmedId = studentId.trim();
    if (trimmedId.length > 64) {
      return NextResponse.json(
        { error: "Invalid Student ID or Password." },
        { status: 401 }
      );
    }

    if (password.length > 72) {
      return NextResponse.json(
        { error: "Invalid Student ID or Password." },
        { status: 401 }
      );
    }

    const normalizedId = trimmedId.toUpperCase();
    const idLimitCheck = checkRateLimit(
      `login:id:${ip}:${normalizedId}`,
      5,
      15 * 60 * 1000
    );

    if (idLimitCheck.limited) {
      return NextResponse.json(
        { error: "Too many login attempts for this account. Please try again later." },
        {
          status: 429,
          headers: {
            "Retry-After": String(
              Math.max(1, Math.ceil((idLimitCheck.resetTime - Date.now()) / 1000))
            ),
          },
        }
      );
    }

    // 1. Fetch student via RPC or persistent student store
    const student = await getStudentForAuth(trimmedId);

    const currentStatus = (student?.status || "").toLowerCase();
    const isAllowedStatus =
      !currentStatus || ["active", "unadmitted", "pending"].includes(currentStatus);

    if (
      !student ||
      student.is_deleted ||
      student.is_blocked ||
      !isAllowedStatus ||
      !student.password_hash
    ) {
      return NextResponse.json(
        { error: "Invalid Student ID or Password." },
        { status: 401 }
      );
    }

    const isMatch = await bcrypt.compare(password, student.password_hash);

    if (!isMatch) {
      return NextResponse.json(
        { error: "Invalid Student ID or Password." },
        { status: 401 }
      );
    }

    const token = await createToken({
      id: student.id,
      student_id: student.student_id,
      name: student.name,
    });

    const response = NextResponse.json({ success: true });
    response.cookies.set({
      name: "vision_learn_session",
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7, 
      path: "/",
    });

    return response;
  } catch (error) {
    console.error("Custom Auth API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
