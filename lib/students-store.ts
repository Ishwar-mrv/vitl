import fs from "fs";
import path from "path";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { createPublicSupabaseClient, createAdminSupabaseClient } from "./supabase-server";

const TEMP_PASS_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

function generateInitialPassword(length = 10): string {
  let result = "";
  for (let i = 0; i < length; i++) {
    result += TEMP_PASS_CHARS[crypto.randomInt(TEMP_PASS_CHARS.length)];
  }
  return result;
}

export function stripStudentSecrets<T extends object>(
  student: T | null | undefined
): Omit<T, "password_hash"> | null {
  if (!student) return null;
  const safe = { ...(student as Record<string, unknown>) };
  delete safe.password_hash;
  return safe as Omit<T, "password_hash">;
}

export interface StudentRecord {
  id: string;
  student_id: string;
  name: string;
  phone: string;
  email?: string | null;
  education?: string | null;
  qualification?: string | null;
  course?: string | null;
  category?: string | null;
  address?: string | null;
  password_hash: string;
  status: string;
  admission_status?: string;
  is_blocked?: boolean;
  is_deleted?: boolean;
  created_at: string;
}

const DATA_FILE = path.join(process.cwd(), "data", "unadmitted-students.json");

function readLocalStudents(): StudentRecord[] {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return [];
    }
    const content = fs.readFileSync(DATA_FILE, "utf-8");
    return JSON.parse(content || "[]");
  } catch (err) {
    console.error("Error reading local students file:", err);
    return [];
  }
}

function writeLocalStudents(students: StudentRecord[]): void {
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(students, null, 2), "utf-8");
  } catch (err) {
    console.error("Error writing local students file:", err);
  }
}

export async function generateNextStudentId(): Promise<string> {
  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();
  const existingIds = new Set<string>();

  // 1. Fetch existing student IDs from Supabase students table
  try {
    const { data: dbStudents } = await supabase
      .from("students")
      .select("student_id");
    if (dbStudents && Array.isArray(dbStudents)) {
      dbStudents.forEach((s: any) => {
        if (s.student_id) existingIds.add(String(s.student_id).trim().toUpperCase());
      });
    }
  } catch (err) {
    console.warn("Could not fetch db students for ID generation:", err);
  }

  // 2. Fetch from local store
  const localStudents = readLocalStudents();
  localStudents.forEach((s) => {
    if (s.student_id) existingIds.add(s.student_id.trim().toUpperCase());
  });

  // 3. Scan for highest VITxxx number (format VIT001, VIT002, etc.)
  let maxSeq = 0;
  for (const id of existingIds) {
    // Strictly match VIT followed by 3 or more digits (VIT001, VIT002, etc.)
    const match = id.match(/^VIT(\d{3,})$/i);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }

  const nextSeq = maxSeq + 1;
  const nextId = `VIT${String(nextSeq).padStart(3, "0")}`;
  return nextId;
}

export async function registerStudent(params: {
  name: string;
  phone: string;
  studying?: string;
  studentClass?: string;
  interests?: string[];
}): Promise<{
  student: StudentRecord;
  student_id: string;
  initialPassword?: string;
  isExisting: boolean;
}> {
  const { name, phone, studying = "School Student", studentClass = "", interests = [] } = params;
  const cleanDigits = phone.trim().replace(/\D/g, "");
  const last10 = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : cleanDigits;

  if (last10.length !== 10) {
    throw new Error("Valid 10-digit mobile number is required.");
  }

  // 1. Check if a student with the same 10-digit mobile number already exists
  const localStudents = readLocalStudents();
  let existingStudent = localStudents.find((s) => {
    if (!s.phone) return false;
    const sDigits = s.phone.replace(/\D/g, "");
    const sLast10 = sDigits.length >= 10 ? sDigits.slice(-10) : sDigits;
    return sLast10 === last10;
  });

  if (!existingStudent) {
    try {
      const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
        ? createAdminSupabaseClient()
        : createPublicSupabaseClient();
      const { data } = await supabase
        .from("students")
        .select("id, student_id, name, phone, status")
        .or(`phone.eq.${last10},phone.ilike.%${last10}`)
        .limit(5);

      const matched = (data || []).find((row) => {
        if (!row.phone) return false;
        const rDigits = String(row.phone).replace(/\D/g, "");
        const rLast10 = rDigits.length >= 10 ? rDigits.slice(-10) : rDigits;
        return rLast10 === last10;
      });
      if (matched) {
        existingStudent = matched as StudentRecord;
      }
    } catch (err) {
      console.warn("Could not query students by phone:", err);
    }
  }

  // If already registered, return existing student with isExisting = true
  if (existingStudent) {
    return {
      student: existingStudent,
      student_id: existingStudent.student_id,
      isExisting: true,
    };
  }

  // 2. Otherwise create a brand new student with a unique temporary password
  let student_id = await generateNextStudentId();
  const initialPassword = generateInitialPassword(10);
  const salt = await bcrypt.genSalt(10);
  const password_hash = await bcrypt.hash(initialPassword, salt);

  const formattedClass = studentClass
    ? (studentClass.startsWith("Class ")
      ? studentClass
      : (studying === "School Student" ? `Class ${studentClass}` : studentClass))
    : studying;

  const studentRecord: StudentRecord = {
    id: crypto.randomUUID(),
    student_id,
    name: name.trim(),
    phone: last10,
    education: formattedClass ? `${studying} (${formattedClass})` : studying,
    qualification: formattedClass,
    course: interests.join(", ") || "General Computer Studies",
    category: studying,
    address: interests.join(", "),
    password_hash,
    status: "active",
    admission_status: "unadmitted",
    is_blocked: false,
    is_deleted: false,
    created_at: new Date().toISOString(),
  };

  // Write to Supabase students table using admin client when available
  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();

  const insertPayload = (rec: StudentRecord) => [
    {
      id: rec.id,
      student_id: rec.student_id,
      name: rec.name,
      phone: rec.phone,
      education: rec.education,
      category: rec.category,
      address: rec.address,
      password_hash: rec.password_hash,
      status: "active",
    },
  ];

  let { error: insertError } = await supabase
    .from("students")
    .insert(insertPayload(studentRecord));

  // Retry once on unique violation (race on phone or student_id)
  if (insertError && insertError.code === "23505") {
    const { data: raceRows } = await supabase
      .from("students")
      .select("id, student_id, name, phone, status")
      .or(`phone.eq.${last10},phone.ilike.%${last10}`)
      .limit(5);

    const racedMatch = (raceRows || []).find((row) => {
      if (!row.phone) return false;
      const rDigits = String(row.phone).replace(/\D/g, "");
      const rLast10 = rDigits.length >= 10 ? rDigits.slice(-10) : rDigits;
      return rLast10 === last10;
    });

    if (racedMatch) {
      return {
        student: racedMatch as StudentRecord,
        student_id: racedMatch.student_id,
        isExisting: true,
      };
    }

    const matchSeq = student_id.match(/^VIT(\d+)$/i);
    const nextNum = matchSeq ? parseInt(matchSeq[1], 10) + 1 : 1;
    student_id = `VIT${String(nextNum).padStart(3, "0")}`;
    studentRecord.student_id = student_id;

    const retryRes = await supabase.from("students").insert(insertPayload(studentRecord));
    insertError = retryRes.error;
  }

  if (insertError) {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NODE_ENV === "production") {
      console.error("Supabase student registration error:", insertError);
      throw new Error("Could not register student account. Please try again.");
    }
    console.warn("Local fallback registration after DB notice:", insertError.message);
  }

  // Keep local fallback updated in non-production environments
  if (process.env.NODE_ENV !== "production") {
    const updated = localStudents.filter((s) => s.student_id !== student_id);
    updated.push(studentRecord);
    writeLocalStudents(updated);
  }

  // Best-effort write to Supabase admissions table
  try {
    await supabase.from("admissions").insert([
      {
        student_name: studentRecord.name,
        phone: studentRecord.phone,
        qualification: studying,
        message: `Student ID: ${student_id} | Interests: ${interests.join(", ")}`,
        status: "pending",
      },
    ]);
  } catch {
    // Non-blocking
  }

  return {
    student: studentRecord,
    student_id,
    initialPassword,
    isExisting: false,
  };
}

export async function getStudentForAuth(studentId: string): Promise<StudentRecord | null> {
  const cleanId = studentId.trim();
  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();

  // 1. Try Supabase get_student_for_auth RPC
  try {
    const { data: students, error } = await supabase.rpc(
      "get_student_for_auth",
      { p_student_id: cleanId }
    );
    if (!error && students && students.length > 0) {
      return students[0] as StudentRecord;
    }
  } catch (err) {
    console.warn("RPC get_student_for_auth error:", err);
  }

  // 2. Fallback to local store (case-insensitive)
  const localStudents = readLocalStudents();
  const found = localStudents.find(
    (s) => s.student_id.toUpperCase() === cleanId.toUpperCase()
  );

  return found || null;
}

export interface StudentLayoutContext {
  id: string;
  student_id: string;
  name: string;
  photo_url?: string | null;
  status?: string | null;
  admission_status?: string | null;
  is_unadmitted: boolean;
  enrollments_count: number;
}

export async function getStudentLayoutContext(session: {
  id: string;
  student_id: string;
  name: string;
}): Promise<StudentLayoutContext> {
  try {
    const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createAdminSupabaseClient()
      : createPublicSupabaseClient();

    const [studentRes, enrollmentsRes] = await Promise.all([
      supabase
        .from("students")
        .select("id, student_id, name, photo_url, status, admission_status")
        .eq("id", session.id)
        .maybeSingle(),
      supabase
        .from("enrollments")
        .select("id", { count: "exact", head: true })
        .eq("student_id", session.id),
    ]);

    const rawStudent =
      studentRes.data ?? stripStudentSecrets(await getStudentById(session.id));
    const safeStudent = rawStudent as
      | (Partial<StudentLayoutContext> & { photo_url?: string | null })
      | null;

    const enrollmentsCount = enrollmentsRes.count || 0;
    const isUnadmitted =
      enrollmentsCount === 0 ||
      safeStudent?.admission_status === "unadmitted" ||
      safeStudent?.admission_status === "pending" ||
      safeStudent?.status === "unadmitted" ||
      safeStudent?.status === "pending";

    return {
      id: safeStudent?.id || session.id,
      student_id: safeStudent?.student_id || session.student_id,
      name: safeStudent?.name || session.name || "Student",
      photo_url: safeStudent?.photo_url || null,
      status: safeStudent?.status ?? null,
      admission_status: safeStudent?.admission_status ?? null,
      is_unadmitted: isUnadmitted,
      enrollments_count: enrollmentsCount,
    };
  } catch (err) {
    console.warn("Failed to resolve student layout context:", err);
    return {
      id: session.id,
      student_id: session.student_id,
      name: session.name || "Student",
      photo_url: null,
      status: null,
      admission_status: "unadmitted",
      is_unadmitted: true,
      enrollments_count: 0,
    };
  }
}

export async function getStudentById(id: string): Promise<StudentRecord | null> {
  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : createPublicSupabaseClient();

  // 1. Try Supabase
  try {
    const { data, error } = await supabase
      .from("students")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (!error && data) {
      return data as StudentRecord;
    }
  } catch (err) {
    console.warn("Supabase get student by ID error:", err);
  }

  // 2. Fallback to local store
  const localStudents = readLocalStudents();
  const found = localStudents.find((s) => s.id === id || s.student_id === id);
  return found || null;
}

export async function updateStudentProfile(
  id: string,
  updates: Record<string, any>
): Promise<StudentRecord | null> {
  const supabase = createAdminSupabaseClient();
  let updated: StudentRecord | null = null;

  try {
    let { data, error } = await supabase
      .from("students")
      .update(updates)
      .eq("id", id)
      .select()
      .maybeSingle();

    // If Postgres complains about missing columns (e.g. bio, interests, qualification), strip them and retry
    if (error && error.code === "42703") {
      console.warn("Retrying student update without non-existent columns:", error.message);
      const safeUpdates = { ...updates };
      delete safeUpdates.bio;
      delete safeUpdates.interests;
      delete safeUpdates.qualification;
      const retry = await supabase
        .from("students")
        .update(safeUpdates)
        .eq("id", id)
        .select()
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (!error && data) {
      updated = data as StudentRecord;
    } else if (error) {
      console.error("Supabase student update error:", error);
    }
  } catch (err) {
    console.warn("Supabase update error:", err);
  }

  // Update local store as well
  const localStudents = readLocalStudents();
  const index = localStudents.findIndex((s) => s.id === id || s.student_id === id);
  if (index !== -1) {
    localStudents[index] = {
      ...localStudents[index],
      ...updates,
    };
    writeLocalStudents(localStudents);
    if (!updated) {
      updated = localStudents[index];
    }
  }

  return updated;
}

export interface StudentSessionStatus {
  id: string;
  student_id: string;
  name: string;
  status?: string | null;
  is_blocked?: boolean | null;
  is_deleted?: boolean | null;
}

export async function getStudentStatusForSession(
  id: string,
  studentId: string
): Promise<StudentSessionStatus | null> {
  let verifiedMissingInDb = false;

  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const supabase = createAdminSupabaseClient();
      const { data, error } = await supabase
        .from("students")
        .select("id, student_id, name, status, is_blocked, is_deleted")
        .eq("id", id)
        .maybeSingle();

      if (!error && data) {
        return {
          id: data.id,
          student_id: data.student_id,
          name: data.name,
          status: data.status ?? null,
          is_blocked: Boolean(data.is_blocked),
          is_deleted: Boolean(data.is_deleted),
        };
      }

      if (!error && !data) {
        verifiedMissingInDb = true;
      }

      if (error) {
        const fallback = await supabase
          .from("students")
          .select("id, student_id, name, status")
          .eq("id", id)
          .maybeSingle();

        if (!fallback.error && fallback.data) {
          return {
            id: fallback.data.id,
            student_id: fallback.data.student_id,
            name: fallback.data.name,
            status: fallback.data.status ?? null,
            is_blocked: false,
            is_deleted: false,
          };
        }

        if (!fallback.error && !fallback.data) {
          verifiedMissingInDb = true;
        }
      }
    }

    if (!verifiedMissingInDb && studentId) {
      const authStudent = await getStudentForAuth(studentId);
      if (authStudent && authStudent.id === id) {
        const record = authStudent as unknown as Record<string, unknown>;
        return {
          id: authStudent.id,
          student_id: authStudent.student_id,
          name: authStudent.name,
          status: typeof record.status === "string" ? record.status : null,
          is_blocked: Boolean(record.is_blocked),
          is_deleted: Boolean(record.is_deleted),
        };
      }
    }
  } catch (err) {
    console.warn("Could not verify live student status:", err);
  }

  const localStudent = readLocalStudents().find((s) => s.id === id) as
    | (StudentRecord & { is_blocked?: boolean; is_deleted?: boolean })
    | undefined;
  if (localStudent) {
    return {
      id: localStudent.id,
      student_id: localStudent.student_id,
      name: localStudent.name,
      status: localStudent.status ?? null,
      is_blocked: Boolean(localStudent.is_blocked),
      is_deleted: Boolean(localStudent.is_deleted),
    };
  }

  if (verifiedMissingInDb) {
    return {
      id,
      student_id: studentId,
      name: "",
      status: "deleted",
      is_blocked: false,
      is_deleted: true,
    };
  }

  return null;
}

export async function updateStudentPassword(
  id: string,
  oldPass: string,
  newPass: string
): Promise<{ success: boolean; error?: string }> {
  const student = await getStudentById(id);
  if (!student) {
    return { success: false, error: "Student not found" };
  }

  if (!student.password_hash) {
    return {
      success: false,
      error: "Password login is not configured for this account. Please contact administrator.",
    };
  }

  const match = await bcrypt.compare(oldPass, student.password_hash);
  if (!match) {
    return { success: false, error: "Incorrect current password" };
  }

  const salt = await bcrypt.genSalt(10);
  const newHash = await bcrypt.hash(newPass, salt);

  const supabase = createAdminSupabaseClient();
  try {
    const { error: passErr } = await supabase
      .from("students")
      .update({ password_hash: newHash })
      .eq("id", id);
    if (passErr) {
      console.error("Supabase password update error:", passErr);
    }
  } catch (e) {
    console.warn("Could not update Supabase password:", e);
  }

  const localStudents = readLocalStudents();
  const index = localStudents.findIndex((s) => s.id === id || s.student_id === id);
  if (index !== -1) {
    localStudents[index].password_hash = newHash;
    writeLocalStudents(localStudents);
  }

  return { success: true };
}
