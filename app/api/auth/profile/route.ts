import { NextResponse } from "next/server";
import { createAdminSupabaseClient, createPublicSupabaseClient } from "@/lib/supabase-server";
import { getStudentById, updateStudentProfile } from "@/lib/students-store";
import { getActiveStudentSession } from "@/lib/auth-session";

function clearSessionUnauthorized(message = "Not authenticated") {
  const response = NextResponse.json({ error: message }, { status: 401 });
  response.cookies.set({
    name: "vision_learn_session",
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
  return response;
}

function isSafePhotoUrl(value: string): boolean {
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    return value.length <= 2_000_000;
  }
  if (value.length > 2048) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

interface ProfileStudentRecord {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  bio?: string | null;
  interests?: string[] | null;
  dob?: string | null;
  gender?: string | null;
  education?: string | null;
  course?: string | null;
  photo_url?: string | null;
  student_id: string;
  status?: string | null;
  admission_status?: string | null;
}

export async function GET() {
  try {
    const session = await getActiveStudentSession();
    if (!session) {
      return clearSessionUnauthorized("Invalid or inactive session");
    }

    const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createAdminSupabaseClient()
      : createPublicSupabaseClient();
    let student: ProfileStudentRecord | null = null;

    const { data: dbStudent } = await supabase
      .from("students")
      .select(
        "id, name, email, phone, bio, interests, dob, gender, education, course, photo_url, student_id, status, admission_status"
      )
      .eq("id", session.id)
      .maybeSingle();

    if (dbStudent) {
      student = dbStudent;
    } else {
      student = await getStudentById(session.id);
    }

    if (!student) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    // Check enrollments count
    let enrollmentsCount = 0;
    try {
      const { count } = await supabase
        .from("enrollments")
        .select("id", { count: "exact", head: true })
        .eq("student_id", session.id);
      enrollmentsCount = count || 0;
    } catch (e) {
      console.warn("Could not fetch enrollments count:", e);
    }

    const isUnadmitted =
      enrollmentsCount === 0 ||
      student?.admission_status === "unadmitted" ||
      student?.admission_status === "pending" ||
      student?.status === "unadmitted" ||
      student?.status === "pending";

    return NextResponse.json({
      id: student.id,
      name: student.name,
      email: student.email || null,
      phone: student.phone || null,
      bio: student.bio || null,
      interests: student.interests || [],
      dob: student.dob || null,
      gender: student.gender || null,
      education: student.education || null,
      course: student.course || null,
      photo_url: student.photo_url || null,
      student_id: student.student_id,
      status: student.status,
      admission_status: student.admission_status,
      is_unadmitted: isUnadmitted,
      enrollments_count: enrollmentsCount,
    });
  } catch (error) {
    console.error("Profile API Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getActiveStudentSession();
    if (!session) {
      return clearSessionUnauthorized("Invalid or inactive session");
    }

    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const {
      name,
      full_name,
      phone,
      gender,
      bio,
      dob,
      email,
      interests,
      photo_url,
      course,
      education,
      qualification,
    } = body as Record<string, unknown>;

    const updateData: Record<string, unknown> = {};
    const updatedName = name ?? full_name;
    if (updatedName !== undefined) {
      if (typeof updatedName !== "string" || !updatedName.trim() || updatedName.trim().length > 100) {
        return NextResponse.json(
          { error: "Name must be between 1 and 100 characters" },
          { status: 400 }
        );
      }
      updateData.name = updatedName.trim();
    }

    if (phone !== undefined) {
      if (phone === null || phone === "") {
        return NextResponse.json({ error: "Valid 10-digit mobile number is required" }, { status: 400 });
      }
      if (typeof phone !== "string") {
        return NextResponse.json({ error: "Invalid phone format" }, { status: 400 });
      }
      const rawDigits = phone.replace(/\D/g, "");
      const cleanPhone =
        rawDigits.length === 12 && rawDigits.startsWith("91")
          ? rawDigits.slice(2)
          : rawDigits.length === 11 && rawDigits.startsWith("0")
          ? rawDigits.slice(1)
          : rawDigits;
      if (cleanPhone.length !== 10) {
        return NextResponse.json({ error: "Valid 10-digit mobile number is required" }, { status: 400 });
      }
      updateData.phone = cleanPhone;
    }

    if (gender !== undefined) {
      if (gender === null || gender === "") {
        updateData.gender = null;
      } else if (typeof gender === "string" && gender.trim().length <= 32) {
        updateData.gender = gender.trim();
      } else {
        return NextResponse.json({ error: "Invalid gender value" }, { status: 400 });
      }
    }

    if (bio !== undefined) {
      if (bio === null || bio === "") {
        updateData.bio = null;
      } else if (typeof bio === "string" && bio.trim().length <= 500) {
        updateData.bio = bio.trim();
      } else {
        return NextResponse.json({ error: "Bio must be 500 characters or fewer" }, { status: 400 });
      }
    }

    if (dob !== undefined) {
      if (dob === null || dob === "") {
        updateData.dob = null;
      } else if (
        typeof dob === "string" &&
        dob.trim().length <= 32 &&
        /^\d{4}-\d{2}-\d{2}$/.test(dob.trim())
      ) {
        updateData.dob = dob.trim();
      } else {
        return NextResponse.json({ error: "Date of birth must use YYYY-MM-DD format" }, { status: 400 });
      }
    }

    if (email !== undefined) {
      if (email === null || email === "") {
        updateData.email = null;
      } else if (
        typeof email === "string" &&
        email.trim().length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ) {
        updateData.email = email.trim().toLowerCase();
      } else {
        return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
      }
    }

    if (interests !== undefined) {
      if (!Array.isArray(interests)) {
        return NextResponse.json({ error: "Interests must be an array" }, { status: 400 });
      }
      if (interests.length > 25) {
        return NextResponse.json({ error: "Too many interests selected" }, { status: 400 });
      }
      const cleanInterests: string[] = [];
      for (const item of interests) {
        if (typeof item !== "string" || item.trim().length === 0 || item.trim().length > 60) {
          return NextResponse.json({ error: "Invalid interest entry" }, { status: 400 });
        }
        cleanInterests.push(item.trim());
      }
      updateData.interests = cleanInterests;
    }

    if (photo_url !== undefined) {
      if (photo_url === null || photo_url === "") {
        updateData.photo_url = null;
      } else if (typeof photo_url === "string" && isSafePhotoUrl(photo_url.trim())) {
        updateData.photo_url = photo_url.trim();
      } else {
        return NextResponse.json(
          { error: "Profile photo must be an HTTPS URL or PNG/JPEG/WEBP/GIF image" },
          { status: 400 }
        );
      }
    }

    if (course !== undefined) {
      if (course === null || course === "") {
        updateData.course = null;
      } else if (typeof course === "string" && course.trim().length <= 100) {
        updateData.course = course.trim();
      } else {
        return NextResponse.json({ error: "Course value must be 100 characters or fewer" }, { status: 400 });
      }
    }

    if (education !== undefined) {
      if (education === null || education === "") {
        updateData.education = null;
      } else if (typeof education === "string" && education.trim().length <= 100) {
        updateData.education = education.trim();
      } else {
        return NextResponse.json({ error: "Education value must be 100 characters or fewer" }, { status: 400 });
      }
    }

    if (qualification !== undefined) {
      if (qualification === null || qualification === "") {
        updateData.qualification = null;
      } else if (typeof qualification === "string" && qualification.trim().length <= 100) {
        updateData.qualification = qualification.trim();
      } else {
        return NextResponse.json(
          { error: "Qualification value must be 100 characters or fewer" },
          { status: 400 }
        );
      }
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { error: "No updatable profile fields provided" },
        { status: 400 }
      );
    }

    const updatedStudent = await updateStudentProfile(session.id, updateData);
    const safeStudent: Record<string, unknown> = updatedStudent
      ? { ...(updatedStudent as unknown as Record<string, unknown>) }
      : {};
    delete safeStudent.password_hash;

    return NextResponse.json({
      profile: safeStudent,
      student: safeStudent,
      success: true,
    });
  } catch (error: unknown) {
    console.error("Profile PATCH Error:", error);
    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
