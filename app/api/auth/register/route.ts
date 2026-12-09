import { NextResponse } from "next/server";
import { registerStudent } from "@/lib/students-store";
import { createToken } from "@/lib/auth-custom";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limitCheck = checkRateLimit(`register:${ip}`, 5, 15 * 60 * 1000);
    if (limitCheck.limited) {
      const retryMinutes = Math.max(1, Math.ceil((limitCheck.resetTime - Date.now()) / 60000));
      return NextResponse.json(
        { error: `Too many registration attempts. Please try again in ${retryMinutes} minutes.` },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.max(1, Math.ceil((limitCheck.resetTime - Date.now()) / 1000))),
          },
        }
      );
    }

    const body = await request.json();
    const { name, phone, studying, studentClass, interests } = body || {};

    const cleanName = typeof name === "string" ? name.trim() : "";
    if (cleanName.length < 2 || cleanName.length > 100) {
      return NextResponse.json(
        { error: "Please enter a valid full name (2-100 characters)." },
        { status: 400 }
      );
    }

    const rawDigits = String(phone || "").replace(/\D/g, "");
    const cleanPhone =
      rawDigits.length === 12 && rawDigits.startsWith("91")
        ? rawDigits.slice(2)
        : rawDigits.length === 11 && rawDigits.startsWith("0")
        ? rawDigits.slice(1)
        : rawDigits;

    if (cleanPhone.length !== 10) {
      return NextResponse.json(
        { error: "A valid 10-digit mobile number is required." },
        { status: 400 }
      );
    }

    const safeStudying =
      typeof studying === "string" && studying.trim().length > 0 && studying.trim().length <= 80
        ? studying.trim()
        : "School Student";
    const safeStudentClass =
      typeof studentClass === "string" ? studentClass.trim().slice(0, 80) : "";
    const safeInterests = Array.isArray(interests)
      ? interests
          .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
          .map((item) => item.trim().slice(0, 60))
          .slice(0, 20)
      : [];

    const { student, initialPassword, isExisting } = await registerStudent({
      name: cleanName,
      phone: cleanPhone,
      studying: safeStudying,
      studentClass: safeStudentClass,
      interests: safeInterests,
    });

    if (isExisting) {
      return NextResponse.json(
        {
          error:
            "An account with this mobile number already exists. Please sign in with your Student ID and password.",
          code: "ACCOUNT_EXISTS",
        },
        { status: 409 }
      );
    }

    // Generate JWT token so newly created student can proceed to dashboard seamlessly
    const token = await createToken({
      id: student.id,
      student_id: student.student_id,
      name: student.name,
    });

    const response = NextResponse.json({
      success: true,
      isExisting: false,
      initialPassword,
      student: {
        id: student.id,
        student_id: student.student_id,
        name: student.name,
        phone: student.phone,
        education: student.education,
        qualification: student.qualification,
      },
    });

    // Set auth cookie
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
  } catch (err: any) {
    console.error("Registration API error:", err);
    return NextResponse.json(
      { error: err.message || "Registration failed. Please try again." },
      { status: 500 }
    );
  }
}
