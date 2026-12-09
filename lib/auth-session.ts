import { cookies } from "next/headers";
import { verifyToken } from "./auth-custom";
import { getStudentStatusForSession } from "./students-store";

export interface ActiveStudentSession {
  id: string;
  student_id: string;
  name: string;
}

const ALLOWED_STATUSES = new Set(["active", "unadmitted", "pending"]);

/**
 * Verifies the `vision_learn_session` JWT cookie AND validates against current
 * student account status so blocked, deleted, or inactive users cannot reuse old tokens.
 */
export async function getActiveStudentSession(): Promise<ActiveStudentSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get("vision_learn_session")?.value;
  if (!token) return null;

  const payload = await verifyToken(token);
  if (!payload?.id || !payload?.student_id) return null;

  const statusRecord = await getStudentStatusForSession(payload.id, payload.student_id);
  if (statusRecord) {
    if (statusRecord.is_deleted || statusRecord.is_blocked) {
      return null;
    }
    const status = (statusRecord.status || "").toLowerCase();
    if (status && !ALLOWED_STATUSES.has(status)) {
      return null;
    }
    if (statusRecord.id && statusRecord.id !== payload.id) {
      return null;
    }
  }

  return {
    id: payload.id,
    student_id: payload.student_id,
    name: statusRecord?.name || payload.name,
  };
}
