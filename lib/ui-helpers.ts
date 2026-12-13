/**
 * Shared mobile UI text, date/time, and status color helpers.
 * Keeps formatting consistent across all student screens.
 */

const SMALL_WORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "by",
  "for",
  "from",
  "in",
  "into",
  "of",
  "on",
  "or",
  "the",
  "to",
  "with",
]);

/**
 * Singular / plural formatting: pluralize(1, "Course") -> "1 Course", pluralize(2, "Course") -> "2 Courses"
 */
export function pluralize(count: number, singular: string, plural?: string): string {
  const safeCount = Number.isFinite(count) ? count : 0;
  const form = safeCount === 1 ? singular : (plural || `${singular}s`);
  return `${safeCount} ${form}`;
}

/**
 * Formats course or module titles cleanly with small words in lowercase
 * (e.g. "Diploma In Computer Applications" -> "Diploma in Computer Applications").
 */
export function formatTitleCase(text?: string | null): string {
  if (!text) return "";
  const words = text.trim().split(/\s+/);
  return words
    .map((word, index) => {
      // Preserve parenthesized/punctuated acronyms like (DCA), CGST,, SGST,, IGST), HTML, CSS
      if (/^\(?[A-Z0-9]{2,6}[),.:;]?$/.test(word)) return word;
      const lower = word.toLowerCase();
      if (index > 0 && index < words.length - 1 && SMALL_WORDS.has(lower)) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

/**
 * Extracts only the lesson name from hierarchical schedule titles like
 * "Module > Chapter: Lesson Name" -> "Lesson Name".
 */
export function extractLessonName(title?: string | null): string {
  if (!title) return "";
  let s = title.trim();
  const gtIdx = s.lastIndexOf(">");
  if (gtIdx !== -1) {
    s = s.slice(gtIdx + 1).trim();
    const colonIdx = s.indexOf(":");
    if (colonIdx !== -1) {
      const afterColon = s.slice(colonIdx + 1).trim();
      if (afterColon) s = afterColon;
    }
  }
  return s;
}

/**
 * Formats time strings in 12-hour format without seconds (e.g. "9:00 AM", "2:30 PM").
 */
export function formatTime12h(timeStr?: string | null): string {
  if (!timeStr) return "";
  const trimmed = String(timeStr).trim();
  if (!trimmed) return "";

  // Range like "10:00 - 11:00" or "10:00:00 AM - 11:00:00 AM"
  if (trimmed.includes(" - ")) {
    return trimmed
      .split(" - ")
      .map((part) => formatTime12h(part))
      .join(" – ");
  }

  // Already has AM/PM (strip any seconds like :00)
  const ampmMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (ampmMatch) {
    const h = parseInt(ampmMatch[1], 10);
    const m = ampmMatch[2];
    const period = ampmMatch[3].toUpperCase();
    return `${h}:${m} ${period}`;
  }

  // Standard 24h HH:mm or HH:mm:ss
  const hmsMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (hmsMatch) {
    let hours = parseInt(hmsMatch[1], 10);
    const minutes = hmsMatch[2];
    const period = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    return `${hours}:${minutes} ${period}`;
  }

  // ISO timestamp
  try {
    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) {
      return d
        .toLocaleTimeString("en-IN", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
          timeZone: "Asia/Kolkata",
        })
        .toUpperCase();
    }
  } catch {
    // ignore
  }

  return trimmed;
}

/**
 * Formats dates with "Today" and "Tomorrow" labels when applicable.
 */
export function formatRelativeDate(
  dateInput?: string | Date | null,
  options: { includeYear?: boolean; fallback?: string } = {}
): string {
  const { includeYear = false, fallback = "" } = options;
  if (!dateInput) return fallback;

  try {
    const d =
      typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())
        ? new Date(`${dateInput.trim()}T00:00:00`)
        : new Date(dateInput);

    if (isNaN(d.getTime())) return String(dateInput);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    const target = new Date(d);
    target.setHours(0, 0, 0, 0);

    if (target.getTime() === today.getTime()) return "Today";
    if (target.getTime() === tomorrow.getTime()) return "Tomorrow";

    return d.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      ...(includeYear ? { year: "numeric" } : {}),
    });
  } catch {
    return fallback || String(dateInput);
  }
}

/**
 * Standardized attendance status thresholds:
 * >= 75% green, 60-74% orange, < 60% red.
 * Always provides an explicit label alongside color classes.
 */
export function getAttendanceStatus(pct: number) {
  if (pct >= 75) {
    return {
      tier: "good" as const,
      isBelowTarget: false,
      label: "On track",
      accentColor: "var(--success)",
      badgeClass: "bg-emerald-500/15 text-[var(--success)] border-emerald-500/25",
      textClass: "text-[var(--success)]",
      barClass: "bg-[var(--success)]",
      iconBoxClass: "bg-emerald-500/15 text-[var(--success)] border-emerald-500/25",
    };
  }
  if (pct >= 60) {
    return {
      tier: "warning" as const,
      isBelowTarget: true,
      label: "Below 75%",
      accentColor: "var(--warning)",
      badgeClass: "bg-amber-500/15 text-[var(--warning)] border-amber-500/25",
      textClass: "text-[var(--warning)]",
      barClass: "bg-[var(--warning)]",
      iconBoxClass: "bg-amber-500/15 text-[var(--warning)] border-amber-500/25",
    };
  }
  return {
    tier: "critical" as const,
    isBelowTarget: true,
    label: "Below 75%",
    accentColor: "var(--danger)",
    badgeClass: "bg-rose-500/15 text-[var(--danger)] border-rose-500/25",
    textClass: "text-[var(--danger)]",
    barClass: "bg-[var(--danger)]",
    iconBoxClass: "bg-rose-500/15 text-[var(--danger)] border-rose-500/25",
  };
}
