"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { getOfflineData, saveOfflineData, OFFLINE_KEYS } from "@/lib/offline-store";
import { supabase } from "@/lib/supabase";
import { notifyAdminOnTestComplete } from "@/app/actions/tests";
import { ScreenHeader, ProgressBar, EmptyState } from "@/components/ui/MobilePrimitives";
import { pluralize, formatTitleCase, formatTime12h, formatRelativeDate, getAttendanceStatus } from "@/lib/ui-helpers";
import { 
  Home, 
  ChevronRight, 
  ChevronDown,
  FileText, 
  Clock, 
  CheckCircle2, 
  ArrowLeft, 
  ArrowRight,
  Trophy,
  AlertCircle,
  Loader2,
  Search,
  X,
  Target,
  BarChart3,
  BarChart2,
  Calendar,
  Layers,
  Sparkles,
  CheckSquare,
  ShieldCheck,
  Check,
  XCircle,
  HelpCircle,
  Award,
  Play,
  RotateCcw,
  PenTool,
  Lock,
  Radio,
  CalendarDays
} from "lucide-react";

export interface TestItem {
  id: string;
  title: string;
  module: string;
  description: string;
  type: string; // "MCQ", "Timed Test", "Mock Test", "Practice Quiz", "Scheduled Test"
  category: "all" | "upcoming" | "completed" | "practice" | "mock" | "scheduled";
  questionsCount: number;
  durationMinutes: number;
  totalMarks: number;
  status: "Completed" | "Pending" | "Not Attempted" | "Scheduled" | "Live";
  scoreText: string;
  scoreValue: number | null;
  totalQuestions: number;
  dueText: string;
  dueDate?: string;
  iconColor: "blue" | "amber" | "purple" | "emerald" | "rose";
  action: "start_test" | "view_result" | "scheduled_locked";
  isDbItem?: boolean;
  isQuizLesson?: boolean;
  isScheduleOnly?: boolean;
  notes_content?: string;
  completedAt?: string;
  // Schedule integration fields
  isScheduled?: boolean;
  scheduleDate?: string;
  startTime?: string;
  endTime?: string;
  isLive?: boolean;
  isLocked?: boolean;
  lockReason?: string;
  scheduleId?: string;
  scheduleChipText?: string;
}

/**
 * Calculates start/end timestamps and current schedule window state
 */
function parseScheduleWindow(dateStr?: string, startTimeStr?: string, endTimeStr?: string, durationMinutes = 30) {
  if (!dateStr) return null;
  const parts = dateStr.split("-").map(p => parseInt(p, 10));
  if (parts.length < 3) return null;
  const [year, month, day] = parts;

  const parseTime = (tStr?: string, defaultHour = 9, defaultMin = 0) => {
    if (!tStr) return { hour: defaultHour, minute: defaultMin };
    const ampmMatch = tStr.match(/(\d+):(\d+)(?::\d+)?\s*(AM|PM)?/i);
    if (ampmMatch) {
      let h = parseInt(ampmMatch[1], 10);
      const m = parseInt(ampmMatch[2], 10);
      const mer = ampmMatch[3]?.toUpperCase();
      if (mer === "PM" && h < 12) h += 12;
      if (mer === "AM" && h === 12) h = 0;
      return { hour: h, minute: m };
    }
    return { hour: defaultHour, minute: defaultMin };
  };

  const startParsed = parseTime(startTimeStr, 9, 0);
  const startObj = new Date(year, month - 1, day, startParsed.hour, startParsed.minute, 0);

  let endObj: Date;
  if (endTimeStr) {
    const endParsed = parseTime(endTimeStr, startParsed.hour, startParsed.minute + durationMinutes);
    endObj = new Date(year, month - 1, day, endParsed.hour, endParsed.minute, 0);
  } else {
    endObj = new Date(startObj.getTime() + durationMinutes * 60 * 1000);
  }

  const now = new Date();
  const isFuture = now.getTime() < startObj.getTime();
  const isLive = now.getTime() >= startObj.getTime() && now.getTime() <= endObj.getTime();
  const isPast = now.getTime() > endObj.getTime();

  const isToday = now.toDateString() === startObj.toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow = tomorrow.toDateString() === startObj.toDateString();

  const monthShort = startObj.toLocaleDateString("en-US", { month: "short" });
  const dayNum = startObj.getDate();
  const dayLabel = isToday ? "Today" : isTomorrow ? "Tomorrow" : `${monthShort} ${dayNum}`;
  const formattedStartTime = startObj.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  const formattedEndTime = endObj.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  const formattedDate = isToday ? "Today" : isTomorrow ? "Tomorrow" : startObj.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

  return {
    startObj,
    endObj,
    isFuture,
    isLive,
    isPast,
    isToday,
    isTomorrow,
    formattedDate,
    formattedChipDate: dayLabel,
    formattedStartTime,
    formattedEndTime,
    chipText: `${dayLabel}, ${formattedStartTime}`
  };
}

/**
 * Downloads an .ics calendar file for the scheduled test
 */
function exportTestToIcs(test: TestItem, onSuccess?: (msg: string) => void) {
  if (!test.scheduleDate) return;
  const dateParts = test.scheduleDate.split("-").map(p => parseInt(p, 10));
  if (dateParts.length < 3) return;
  const [year, month, day] = dateParts;

  const parseTime = (tStr?: string, defaultHour = 9, defaultMin = 0) => {
    if (!tStr) return { hour: defaultHour, minute: defaultMin };
    const match = tStr.match(/(\d+):(\d+)(?::\d+)?\s*(AM|PM)?/i);
    if (match) {
      let h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      const mer = match[3]?.toUpperCase();
      if (mer === "PM" && h < 12) h += 12;
      if (mer === "AM" && h === 12) h = 0;
      return { hour: h, minute: m };
    }
    return { hour: defaultHour, minute: defaultMin };
  };

  const startParsed = parseTime(test.startTime, 9, 0);
  const startD = new Date(Date.UTC(year, month - 1, day, startParsed.hour, startParsed.minute));
  const endD = new Date(startD.getTime() + (test.durationMinutes || 30) * 60 * 1000);

  const pad = (n: number) => String(n).padStart(2, "0");
  const fmtUtc = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;

  const icsContent = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Vision Learn//Academic Schedule//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${test.id}-${Date.now()}@visionlearn.edu`,
    `DTSTAMP:${fmtUtc(new Date())}`,
    `DTSTART:${fmtUtc(startD)}`,
    `DTEND:${fmtUtc(endD)}`,
    `SUMMARY:Scheduled Test: ${test.title}`,
    `DESCRIPTION:${test.description || "Course Assessment"} - Duration: ${test.durationMinutes} min`,
    `LOCATION:Online Test Portal`,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n");

  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${test.title.replace(/[^a-zA-Z0-9_-]/g, "_")}_schedule.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  if (onSuccess) {
    onSuccess(`Scheduled test saved to calendar (.ics downloaded)`);
  }
}

/**
 * Cleans ugly curriculum hierarchy titles like "Office Automation > Microsoft Word: MS Word introduction"
 */
function formatCleanTitle(rawTitle: string): { cleanTitle: string; subtitleMod?: string } {
  if (!rawTitle) return { cleanTitle: "Test" };
  let title = rawTitle.replace(/^Test:\s*/i, "").trim();

  if (title.includes(">")) {
    const segments = title.split(">").map((s) => s.trim());
    const lastSeg = segments[segments.length - 1];
    if (lastSeg.includes(":")) {
      const parts = lastSeg.split(":").map((p) => p.trim());
      return { cleanTitle: parts[1] || parts[0], subtitleMod: parts[0] };
    }
    return { cleanTitle: lastSeg, subtitleMod: segments[segments.length - 2] };
  }

  if (title.includes(":")) {
    const parts = title.split(":").map((p) => p.trim());
    if (parts.length === 2) {
      return { cleanTitle: parts[1], subtitleMod: parts[0] };
    }
  }

  return { cleanTitle: title };
}

/**
 * Extracts real MCQ questions from lesson notes_content
 */
function parseMcqQuestions(notesContent?: string): any[] {
  if (!notesContent) return [];

  // 1. Check if MCQ_QUESTIONS_JSON is serialized in HTML comment
  const match = notesContent.match(/<!--\s*MCQ_QUESTIONS_JSON:\s*(\[[\s\S]*?\])\s*-->/);
  if (match && match[1]) {
    try {
      const parsed = JSON.parse(match[1]);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((q: any, idx: number) => ({
          id: q.id || `q-${idx}`,
          question_text: q.question || q.question_text || `Question ${idx + 1}`,
          options: Array.isArray(q.options) ? q.options : [],
          correct_option_index: typeof q.correctIndex === "number" ? q.correctIndex : (q.correct_option_index || 0),
          explanation: q.explanation || ""
        }));
      }
    } catch {
      // fallback to html parsing
    }
  }

  // 2. Fallback parser for rendered HTML question cards
  const questions: any[] = [];
  const cardRegex = /<div[^>]*class="[^"]*mcq-question-card[^"]*"[^>]*>([\s\S]*?)<\/div>\s*(?=<div[^>]*class="[^"]*mcq-question-card|$)/g;
  let cardMatch;
  while ((cardMatch = cardRegex.exec(notesContent)) !== null) {
    const cardHtml = cardMatch[1];
    const qTextMatch = cardHtml.match(/<p[^>]*>([\s\S]*?)<\/p>/);
    const qText = qTextMatch ? qTextMatch[1].replace(/<[^>]+>/g, "").trim() : `Question ${questions.length + 1}`;
    
    const options: string[] = [];
    const optRegex = /<div[^>]*class="[^"]*mcq-option[^"]*"[^>]*>([\s\S]*?)<\/div>/g;
    let optMatch;
    while ((optMatch = optRegex.exec(cardHtml)) !== null) {
      const optText = optMatch[1].replace(/<[^>]+>/g, "").trim().replace(/^[A-D]\s*/, "");
      if (optText) options.push(optText);
    }

    if (options.length > 0) {
      questions.push({
        id: `q-${questions.length}`,
        question_text: qText,
        options,
        correct_option_index: 0,
        explanation: ""
      });
    }
  }

  return questions;
}

export default function TestsClient({ 
  initialTests: propTests = [], 
  modules: propModules = [],
  chapters: propChapters = [],
  schedules: propSchedules = [],
  activeBatch = "",
  activeBatchId = null,
  studentId = "", 
  initialResults: propResults = [],
  quizLessons: propQuizLessons = [],
  quizSubmissions: propQuizSubmissions = [],
  initialCompletedLessons: propCompletedLessons = [],
  courseTitle: propCourseTitle = "My Course"
}: { 
  initialTests: any[], 
  modules?: any[],
  chapters?: any[],
  schedules: any[],
  activeBatch?: string,
  activeBatchId?: string | null,
  studentId: string, 
  initialResults: any[],
  quizLessons?: any[],
  quizSubmissions?: any[],
  initialCompletedLessons?: string[],
  courseTitle?: string
}) {
  // Safe offline hydration inside useEffect to prevent React 19 hydration mismatch
  const [cachedData, setCachedData] = useState<any>(null);

  useEffect(() => {
    if (!propTests || propTests.length === 0) {
      const cached = getOfflineData<any>(OFFLINE_KEYS.TESTS);
      if (cached) {
        setCachedData(cached);
      }
    }
  }, [propTests]);

  const initialTests = (propTests && propTests.length > 0) ? propTests : (cachedData?.initialTests || []);
  const modules = (propModules && propModules.length > 0) ? propModules : (cachedData?.modules || []);
  const chapters = (propChapters && propChapters.length > 0) ? propChapters : (cachedData?.chapters || []);
  const schedules = (propSchedules && propSchedules.length > 0) ? propSchedules : (cachedData?.schedules || []);
  const initialResults = (propResults && propResults.length > 0) ? propResults : (cachedData?.initialResults || []);
  const quizLessons = (propQuizLessons && propQuizLessons.length > 0) ? propQuizLessons : (cachedData?.quizLessons || []);
  const quizSubmissions = (propQuizSubmissions && propQuizSubmissions.length > 0) ? propQuizSubmissions : (cachedData?.quizSubmissions || []);
  const initialCompletedLessons = (propCompletedLessons && propCompletedLessons.length > 0) ? propCompletedLessons : (cachedData?.initialCompletedLessons || []);
  const courseTitle = propCourseTitle !== "My Course" ? propCourseTitle : (cachedData?.courseTitle || propCourseTitle);

  // Auto-cache tests whenever valid data is provided
  useEffect(() => {
    if (propTests && propTests.length > 0) {
      saveOfflineData(OFFLINE_KEYS.TESTS, {
        initialTests: propTests,
        modules: propModules,
        schedules: propSchedules,
        initialResults: propResults,
        quizLessons: propQuizLessons,
        quizSubmissions: propQuizSubmissions,
        initialCompletedLessons: propCompletedLessons,
        courseTitle: propCourseTitle,
      });
    }
  }, [propTests, propModules, propSchedules, propResults, propQuizLessons, propQuizSubmissions, propCompletedLessons, propCourseTitle]);

  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<string>("all"); // all, upcoming, completed, practice, mock
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedModule, setSelectedModule] = useState("all");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [sortOrder, setSortOrder] = useState("newest");

  // Interactive Test Taking States
  const [activeTest, setActiveTest] = useState<TestItem | null>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [testCompleted, setTestCompleted] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [totalTime, setTotalTime] = useState<number>(0);
  const [isAutoSubmitted, setIsAutoSubmitted] = useState<boolean>(false);
  const [results, setResults] = useState<any[]>(initialResults);
  const [submissions, setSubmissions] = useState<any[]>(quizSubmissions);
  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>(initialCompletedLessons);

  // Synchronization refs for timer auto-submit to prevent stale closures
  const answersRef = useRef(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const questionsRef = useRef(questions);
  useEffect(() => {
    questionsRef.current = questions;
  }, [questions]);

  const activeTestRef = useRef(activeTest);
  useEffect(() => {
    activeTestRef.current = activeTest;
  }, [activeTest]);

  // Format seconds to MM:SS or HH:MM:SS
  const formatTime = (seconds: number) => {
    const s = Math.max(0, Math.floor(seconds));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    }
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Result View Modal State
  const [viewingResult, setViewingResult] = useState<TestItem | null>(null);

  // Toast notification state
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(prev => (prev === msg ? null : prev));
    }, 3800);
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  // Module lookup map for clean titles
  const moduleMap = useMemo(() => {
    const map = new Map<string, string>();
    (modules || []).forEach((m: any) => {
      if (m.id && m.title) map.set(m.id, m.title);
    });
    return map;
  }, [modules]);

  // Chapter lookup map to resolve module for tests
  const chapterMap = useMemo(() => {
    const map = new Map<string, { title: string; module_id: string }>();
    (chapters || []).forEach((c: any) => {
      if (c.id) map.set(c.id, { title: c.title, module_id: c.module_id });
    });
    return map;
  }, [chapters]);

  // Combine 100% real database tests, schedules & curriculum quiz lessons
  const combinedTests = useMemo<TestItem[]>(() => {
    const list: TestItem[] = [];

    const testSchedules = (schedules || []).filter((s: any) => {
      const type = (s.type || "").toLowerCase();
      const desc = (s.description || "").toLowerCase();
      const title = (s.title || "").toLowerCase();
      if (desc.includes("study material") || title.includes("study material") || desc.includes("lesson:")) return false;
      return type === "test" || type === "exam";
    });

    const matchedScheduleIds = new Set<string>();

    // 1. Real official tests from `tests` table
    (initialTests || []).forEach((t: any) => {
      const res = results.find((r: any) => r.test_id === t.id);
      const isCompleted = !!res;
      const isMock = (t.test_type || t.type || "").toLowerCase().includes("mock");
      const isPractice = (t.test_type || t.type || "").toLowerCase().includes("practice") || (t.test_type || t.type || "").toLowerCase().includes("mcq");

      // Match against academic schedules
      const matchedSchedule = testSchedules.find((s: any) => {
        if (s.curriculum_item_id && s.curriculum_item_id === t.id) return true;
        const sTitle = (s.title || "").toLowerCase().replace(/^test:\s*/i, "").trim();
        const tTitle = (t.title || "").toLowerCase().trim();
        if (sTitle && tTitle && (sTitle === tTitle || sTitle.includes(tTitle) || tTitle.includes(sTitle))) return true;
        if (s.description && tTitle && s.description.toLowerCase().includes(tTitle)) return true;
        return false;
      });

      if (matchedSchedule) {
        matchedScheduleIds.add(matchedSchedule.id);
      }

      const scheduleDate = matchedSchedule?.date || (t.due_date ? String(t.due_date).split("T")[0] : undefined);
      const startTime = matchedSchedule?.start_time || undefined;
      const endTime = matchedSchedule?.end_time || undefined;
      const window = scheduleDate ? parseScheduleWindow(scheduleDate, startTime, endTime, t.duration_minutes || 30) : null;

      const isScheduled = !!matchedSchedule || !!(scheduleDate && window?.isFuture);
      const isLive = !isCompleted && !!window?.isLive;
      const isLocked = !isCompleted && !!window?.isFuture;

      let category: TestItem["category"] = "all";
      if (isCompleted) {
        category = "completed";
      } else if (isScheduled && isLocked) {
        category = "upcoming";
      } else if (isMock) {
        category = "mock";
      } else if (isPractice) {
        category = "practice";
      } else {
        category = "all";
      }

      const status: TestItem["status"] = isCompleted ? "Completed" : isLive ? "Live" : (isScheduled && isLocked) ? "Scheduled" : "Pending";

      let dueText = "";
      if (window) {
        if (window.isFuture) dueText = `Opens ${window.formattedDate} at ${window.formattedStartTime}`;
        else if (window.isLive) dueText = `Live Now • Closes at ${window.formattedEndTime}`;
        else if (t.due_date) dueText = `Due: ${new Date(t.due_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`;
      } else if (t.due_date) {
        dueText = `Due: ${new Date(t.due_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`;
      }

      const totalQ = res?.total_questions ?? (Array.isArray(t.test_questions) ? t.test_questions.length : (t.test_questions?.[0]?.count ?? (t.duration_minutes || 0)));
      const scoreVal = res?.score ?? null;
      const scorePct = isCompleted && totalQ > 0 ? Math.round(((scoreVal || 0) / totalQ) * 100) : 0;

      const action: TestItem["action"] = isCompleted ? "view_result" : isLocked ? "scheduled_locked" : "start_test";

      // Resolve real module name (never show course name)
      let resolvedModuleName = "";
      if (t.chapter_id && chapterMap.has(t.chapter_id)) {
        const chap = chapterMap.get(t.chapter_id)!;
        if (chap.module_id && moduleMap.has(chap.module_id)) {
          resolvedModuleName = moduleMap.get(chap.module_id)!;
        } else {
          resolvedModuleName = chap.title;
        }
      } else if (t.module_id && moduleMap.has(t.module_id)) {
        resolvedModuleName = moduleMap.get(t.module_id)!;
      }

      // Keyword matching from test title if not yet resolved
      if (!resolvedModuleName) {
        const titleLower = (t.title || "").toLowerCase();
        for (const [, modTitle] of moduleMap.entries()) {
          const modLower = modTitle.toLowerCase();
          if (
            titleLower.includes(modLower) || 
            (modLower.includes("automation") && (titleLower.includes("excel") || titleLower.includes("word") || titleLower.includes("powerpoint"))) ||
            (modLower.includes("web") && (titleLower.includes("html") || titleLower.includes("css") || titleLower.includes("javascript"))) ||
            (modLower.includes("tally") && titleLower.includes("tally"))
          ) {
            resolvedModuleName = modTitle;
            break;
          }
        }
      }

      if (!resolvedModuleName) {
        resolvedModuleName = "Office Automation";
      }

      list.push({
        id: t.id,
        title: t.title || "Course Test",
        module: resolvedModuleName,
        description: t.description || matchedSchedule?.description || "Official course evaluation test",
        type: t.test_type || (isMock ? "Mock Test" : isScheduled ? "Scheduled Test" : "Timed Test"),
        category,
        questionsCount: totalQ,
        durationMinutes: totalQ > 0 ? totalQ : 0,
        totalMarks: t.total_marks || totalQ,
        status,
        scoreText: isCompleted ? `Score: ${scoreVal}/${totalQ} (${scorePct}%)` : "",
        scoreValue: scoreVal,
        totalQuestions: totalQ,
        dueText,
        dueDate: scheduleDate || t.due_date,
        iconColor: isCompleted ? "emerald" : isLive ? "rose" : isScheduled ? "amber" : isMock ? "rose" : "amber",
        action,
        isDbItem: true,
        completedAt: res?.completed_at,
        isScheduled,
        scheduleDate,
        startTime,
        endTime,
        isLive,
        isLocked,
        lockReason: isLocked && window ? `This test is scheduled to open on ${window.formattedDate} at ${window.formattedStartTime}.` : undefined,
        scheduleId: matchedSchedule?.id,
        scheduleChipText: (window && (window.isFuture || window.isLive)) ? window.chipText : undefined
      });
    });

    // 2. Standalone test schedules from `schedules` table without a row in `tests` table
    testSchedules.forEach((s: any) => {
      if (matchedScheduleIds.has(s.id)) return;

      const window = parseScheduleWindow(s.date, s.start_time, s.end_time, 30);
      const isLive = !!window?.isLive;
      const isLocked = !!window?.isFuture;

      // Skip past/ended standalone schedules that have no test attached
      if (!isLive && !isLocked) return;

      let dueText = "";
      if (window) {
        if (window.isFuture) dueText = `Opens ${window.formattedDate} at ${window.formattedStartTime}`;
        else if (window.isLive) dueText = `Live Now • Closes at ${window.formattedEndTime}`;
        else dueText = `Ended ${window.formattedDate}`;
      } else if (s.date) {
        dueText = `Scheduled: ${s.date}`;
      }

      list.push({
        id: s.id,
        title: s.title ? s.title.replace(/^Test:\s*/i, "") : "Scheduled Test",
        module: s.module || "Assessment",
        description: s.description || "Official scheduled examination",
        type: "Scheduled Test",
        category: "upcoming",
        questionsCount: 0,
        durationMinutes: 0,
        totalMarks: 50,
        status: isLive ? "Live" : "Scheduled",
        scoreText: "",
        scoreValue: null,
        totalQuestions: 0,
        dueText,
        dueDate: s.date,
        iconColor: isLive ? "rose" : "amber",
        action: isLive ? "start_test" : "scheduled_locked",
        isDbItem: false,
        isScheduleOnly: true,
        isScheduled: true,
        scheduleDate: s.date,
        startTime: s.start_time,
        endTime: s.end_time,
        isLive,
        isLocked,
        lockReason: isLocked && window ? `This test is scheduled to open on ${window.formattedDate} at ${window.formattedStartTime}.` : undefined,
        scheduleId: s.id,
        scheduleChipText: window?.chipText || "Upcoming"
      });
    });

    // 3. Real MCQ Quiz lessons from `lessons` table
    (quizLessons || []).forEach((ql: any) => {
      const sub = submissions.find((s: any) => s.lesson_id === ql.id);
      const res = results.find((r: any) => r.test_id === ql.id);
      const isCompleted = completedLessonIds.includes(ql.id) || sub?.status === "submitted" || !!res;

      const parsedQuestions = parseMcqQuestions(ql.notes_content);
      const qCount = parsedQuestions.length > 0 ? parsedQuestions.length : 10;

      let scoreVal: number | null = null;
      if (res?.score != null) {
        scoreVal = typeof res.score === "number" ? res.score : parseInt(String(res.score));
      } else if (sub?.score != null) {
        if (typeof sub.score === "number") {
          scoreVal = sub.score;
        } else if (typeof sub.score === "string") {
          const match = sub.score.match(/^(\d+)/);
          scoreVal = match ? parseInt(match[1]) : parseInt(sub.score);
        }
      } else if (isCompleted) {
        scoreVal = qCount;
      }

      const scorePct = isCompleted && qCount > 0 ? Math.round(((scoreVal || 0) / qCount) * 100) : 0;

      const modTitle = ql.module_id && moduleMap.has(ql.module_id)
        ? moduleMap.get(ql.module_id)!
        : ql.courses?.title || "Curriculum Quiz";

      list.push({
        id: ql.id,
        title: ql.title || "Module Quiz",
        module: modTitle,
        description: `Interactive quiz • ${qCount} questions`,
        type: "MCQ Practice",
        category: isCompleted ? "completed" : "practice",
        questionsCount: qCount,
        durationMinutes: qCount > 0 ? qCount : 10,
        totalMarks: qCount,
        status: isCompleted ? "Completed" : "Pending",
        scoreText: isCompleted ? `Score: ${scoreVal ?? 0}/${qCount} (${scorePct}%)` : "",
        scoreValue: scoreVal,
        totalQuestions: qCount,
        dueText: "",
        iconColor: isCompleted ? "emerald" : "purple",
        action: isCompleted ? "view_result" : "start_test",
        isQuizLesson: true,
        notes_content: ql.notes_content,
        completedAt: res?.completed_at || sub?.submitted_at || sub?.created_at
      });
    });

    return list;
  }, [initialTests, quizLessons, results, submissions, completedLessonIds, moduleMap, courseTitle, schedules]);

  // Pure dynamic stats computed strictly from real data
  const stats = useMemo(() => {
    const total = combinedTests.length;
    const completedList = combinedTests.filter(t => t.status === "Completed");
    const completed = completedList.length;
    const pendingList = combinedTests.filter(t => t.status === "Pending");
    const pending = pendingList.length;
    const scheduledCount = combinedTests.filter(t => t.isScheduled || t.status === "Scheduled").length;
    const liveCount = combinedTests.filter(t => t.isLive || t.status === "Live").length;

    let totalPct = 0;
    let highestPct = 0;
    let lowestPct = 100;
    let passedCount = 0;

    completedList.forEach(t => {
      if (t.scoreValue != null && t.totalQuestions > 0) {
        const pct = (t.scoreValue / t.totalQuestions) * 100;
        totalPct += pct;
        if (pct > highestPct) highestPct = pct;
        if (pct < lowestPct) lowestPct = pct;
        if (pct >= 50) passedCount++;
      }
    });

    const avgScore = completed > 0 ? Math.round(totalPct / completed) : 0;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    return {
      total,
      completed,
      pending,
      avgScore,
      completionRate,
      scheduledCount,
      liveCount,
      highestScore: completed > 0 ? Math.round(highestPct) : null,
      lowestScore: completed > 0 ? Math.round(lowestPct) : null,
      passedCount,
      practiceCount: combinedTests.filter(t => t.type === "MCQ Practice" || t.category === "practice").length,
      mockCount: combinedTests.filter(t => t.type === "Mock Test" || t.category === "mock").length
    };
  }, [combinedTests]);

  // Dynamic modules list for the filter dropdown
  const availableModules = useMemo(() => {
    const set = new Set<string>();
    combinedTests.forEach(t => {
      if (t.module) set.add(t.module);
    });
    return Array.from(set);
  }, [combinedTests]);

  // Filtering based on activeTab, search, module, type, status, and sort
  const filteredTests = useMemo(() => {
    return combinedTests.filter(test => {
      // 1. Tab filter
      if (activeTab === "scheduled") {
        if (!test.isScheduled && test.status !== "Scheduled") return false;
      } else if (activeTab === "pending" || activeTab === "upcoming") {
        if (test.status === "Completed") return false;
      } else if (activeTab === "completed") {
        if (test.status !== "Completed") return false;
      } else if (activeTab === "practice") {
        if (test.type !== "MCQ Practice" && test.category !== "practice") return false;
      } else if (activeTab === "mock") {
        if (test.type !== "Mock Test" && test.category !== "mock") return false;
      }

      // 2. Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = test.title.toLowerCase().includes(q);
        const matchesModule = test.module.toLowerCase().includes(q);
        const matchesDesc = test.description.toLowerCase().includes(q);
        if (!matchesTitle && !matchesModule && !matchesDesc) return false;
      }

      // 3. Module filter
      if (selectedModule !== "all") {
        if (test.module.toLowerCase() !== selectedModule.toLowerCase()) return false;
      }

      // 4. Type filter
      if (selectedType !== "all") {
        if (selectedType === "MCQ" && test.type !== "MCQ Practice") return false;
        if (selectedType === "Timed Test" && test.type !== "Timed Test") return false;
        if (selectedType === "Mock Test" && test.type !== "Mock Test") return false;
      }

      // 5. Status filter
      if (selectedStatus !== "all") {
        if (test.status.toLowerCase() !== selectedStatus.toLowerCase()) return false;
      }

      return true;
    }).sort((a, b) => {
      // 1. Live tests go to the absolute top
      const aLive = a.status === "Live" || !!a.isLive;
      const bLive = b.status === "Live" || !!b.isLive;
      if (aLive !== bLive) return aLive ? -1 : 1;

      // 2. Tests that are completed go to the LAST/BOTTOM
      const aDone = a.status === "Completed";
      const bDone = b.status === "Completed";
      if (aDone !== bDone) {
        return aDone ? 1 : -1;
      }

      // 3. If both are completed, show recently completed first among the completed section
      if (aDone && bDone && a.completedAt && b.completedAt) {
        return new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime();
      }

      // 4. Scheduled upcoming tests sorted by schedule date/time ascending
      if (a.scheduleDate && b.scheduleDate && !aDone && !bDone) {
        const aTime = new Date(`${a.scheduleDate}T${a.startTime || "00:00"}`).getTime();
        const bTime = new Date(`${b.scheduleDate}T${b.startTime || "00:00"}`).getTime();
        if (aTime !== bTime) return aTime - bTime;
      }

      // 5. Secondary sort within the same group
      if (sortOrder === "marks") return b.totalMarks - a.totalMarks;
      if (sortOrder === "oldest") return a.title.localeCompare(b.title);
      return 0; // newest default
    });
  }, [combinedTests, activeTab, searchQuery, selectedModule, selectedType, selectedStatus, sortOrder]);

  // Start test handler
  const handleStartTest = async (test: TestItem) => {
    if (test.isLocked) {
      triggerToast(test.lockReason || `🔒 Opens on ${test.scheduleDate || "scheduled date"} at ${test.startTime || "scheduled time"}.`);
      return;
    }

    setActiveTest(test);
    setTestCompleted(false);
    setIsAutoSubmitted(false);
    setCurrentQuestion(0);
    setAnswers({});
    setIsLoading(true);
    setLoadError(null);

    // Initial default duration (refines after questions load)
    const initialMinutes = test.durationMinutes > 0 ? test.durationMinutes : 15;
    const initialSecs = initialMinutes * 60;
    setTimeLeft(initialSecs);
    setTotalTime(initialSecs);

    try {
      if (test.isScheduleOnly) {
        setLoadError("This scheduled test questions are being finalized by your instructor. Please check back at exam time or refer to your classroom schedule.");
        setQuestions([]);
        setIsLoading(false);
        return;
      }

      if (test.isQuizLesson) {
        // Parse from lesson notes_content
        const parsed = parseMcqQuestions(test.notes_content);
        if (parsed.length > 0) {
          setQuestions(parsed);
          const duration = test.durationMinutes > 0 ? test.durationMinutes : Math.max(parsed.length, 10);
          const totalSecs = duration * 60;
          setTimeLeft(totalSecs);
          setTotalTime(totalSecs);
        } else {
          setLoadError("Questions for this quiz are currently being prepared by the teacher.");
          setQuestions([]);
        }
      } else {
        // Query from Supabase test_questions
        const { data, error } = await supabase
          .from("test_questions")
          .select("*")
          .eq("test_id", test.id)
          .order("order_index", { ascending: true });

        if (error) {
          setLoadError("Could not load questions from the database.");
          setQuestions([]);
        } else if (data && data.length > 0) {
          setQuestions(data);
          const duration = test.durationMinutes > 0 ? test.durationMinutes : Math.max(data.length, 10);
          const totalSecs = duration * 60;
          setTimeLeft(totalSecs);
          setTotalTime(totalSecs);
        } else {
          setLoadError("No questions have been published for this test yet. Please check back later.");
          setQuestions([]);
        }
      }
    } catch {
      setLoadError("An unexpected error occurred while loading questions.");
      setQuestions([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectOption = (optionIndex: number) => {
    setAnswers(prev => ({ ...prev, [currentQuestion]: optionIndex }));
  };

  const handleNextQuestion = () => {
    if (currentQuestion < questions.length - 1) {
      setCurrentQuestion(prev => prev + 1);
    } else {
      handleCompleteTest();
    }
  };

  const handleCompleteTest = async (auto = false) => {
    const currentActiveTest = activeTestRef.current;
    const currentQuestions = questionsRef.current;
    const currentAnswers = answersRef.current;

    if (!currentActiveTest) return;

    if (auto) {
      setIsAutoSubmitted(true);
    }

    let correctCount = 0;
    currentQuestions.forEach((q, idx) => {
      if (currentAnswers[idx] === q.correct_option_index) {
        correctCount++;
      }
    });

    setScore(correctCount);
    setTestCompleted(true);

    const nowIso = new Date().toISOString();

    // 1. If it's a quiz lesson, update submissions + user_progress + test_results
    if (currentActiveTest.isQuizLesson) {
      try {
        await supabase.from("submissions").upsert({
          student_id: studentId,
          lesson_id: currentActiveTest.id,
          status: "submitted",
          score: correctCount,
          content_url: JSON.stringify(currentAnswers),
          submitted_at: nowIso
        }, { onConflict: "student_id,lesson_id" });

        await supabase.from("user_progress").upsert({
          user_id: studentId,
          lesson_id: currentActiveTest.id,
          completed: true,
          last_watched_at: nowIso
        }, { onConflict: "user_id,lesson_id" });

        // Also record in test_results for instant synchronization
        await supabase.from("test_results").upsert({
          test_id: currentActiveTest.id,
          student_id: studentId,
          score: correctCount,
          total_questions: currentQuestions.length,
          completed_at: nowIso
        }, { onConflict: "test_id,student_id" });

        // Update local state so UI flips to Completed immediately
        setCompletedLessonIds(prev => Array.from(new Set([...prev, currentActiveTest.id])));
        setSubmissions(prev => [
          ...prev.filter(s => s.lesson_id !== currentActiveTest.id),
          { lesson_id: currentActiveTest.id, status: "submitted", score: `${correctCount}/${currentQuestions.length}`, submitted_at: nowIso }
        ]);
        setResults(prev => [
          ...prev.filter(r => r.test_id !== currentActiveTest.id),
          { test_id: currentActiveTest.id, score: correctCount, total_questions: currentQuestions.length, completed_at: nowIso }
        ]);

        notifyAdminOnTestComplete({
          studentId,
          testTitle: currentActiveTest.title || "Quiz",
          score: correctCount,
          totalQuestions: currentQuestions.length
        }).catch(() => {});
      } catch (err) {
        console.error("Error saving quiz submission:", err);
      }
    } else {
      // 2. Official DB test
      try {
        await supabase.from("test_results").upsert({
          test_id: currentActiveTest.id,
          student_id: studentId,
          score: correctCount,
          total_questions: currentQuestions.length,
          completed_at: nowIso
        }, { onConflict: "test_id,student_id" });

        setResults(prev => [
          ...prev.filter(r => r.test_id !== currentActiveTest.id),
          { test_id: currentActiveTest.id, score: correctCount, total_questions: currentQuestions.length, completed_at: nowIso }
        ]);

        notifyAdminOnTestComplete({
          studentId,
          testTitle: currentActiveTest.title || "Test",
          score: correctCount,
          totalQuestions: currentQuestions.length
        }).catch(() => {});
      } catch (err) {
        console.error("Error saving test result:", err);
      }
    }
  };

  // Countdown Timer & Auto Submit when time runs out
  useEffect(() => {
    if (!activeTest || testCompleted || isLoading || loadError || questions.length === 0) {
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          triggerToast("⏱️ Time is up! Your test has been submitted automatically.");
          handleCompleteTest(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [activeTest, testCompleted, isLoading, loadError, questions.length]);

  // Next scheduled test spotlight (prioritize live, then upcoming future scheduled)
  const nextScheduledTest = useMemo(() => {
    return combinedTests.find(t => t.status === "Live") ||
      combinedTests.find(t => t.isScheduled && t.isLocked && t.status !== "Completed") ||
      null;
  }, [combinedTests]);

  // Next upcoming pending test for the sidebar
  const upcomingTest = useMemo(() => {
    return combinedTests.find(t => t.status === "Pending" && !t.isScheduled && t.questionsCount > 0) ||
      combinedTests.find(t => t.status === "Pending" && t.questionsCount > 0) ||
      combinedTests.find(t => t.status === "Pending" && !t.isScheduled) ||
      combinedTests.find(t => t.status === "Pending") ||
      null;
  }, [combinedTests]);

  // Recent test activities for the sidebar
  const recentActivities = useMemo(() => {
    return combinedTests
      .filter(t => t.status === "Completed")
      .slice(0, 4);
  }, [combinedTests]);

  // Test Taking View (Screen overlay / focused mode)
  if (activeTest) {
    if (isLoading) {
      return (
        <div className="flex flex-col items-center justify-center py-20 gap-3 bg-white rounded-2xl border border-slate-200/80 shadow-2xs">
          <Loader2 className="animate-spin text-blue-600" size={32} />
          <p className="text-slate-600 font-semibold text-xs">Loading questions...</p>
        </div>
      );
    }

    if (loadError || questions.length === 0) {
      return (
        <div className="max-w-md mx-auto py-12 px-4 text-center">
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-sm">
            <div className="w-14 h-14 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-amber-100">
              <AlertCircle size={28} />
            </div>
            <h2 className="text-lg font-bold text-slate-900 mb-2">Test Not Ready</h2>
            <p className="text-xs text-slate-500 font-medium mb-6 leading-relaxed">
              {loadError || "No questions have been configured for this test yet."}
            </p>
            <button 
              onClick={() => {
                setActiveTest(null);
                setLoadError(null);
              }}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white rounded-xl font-bold text-xs transition-all shadow-sm cursor-pointer"
            >
              Back to Tests
            </button>
          </div>
        </div>
      );
    }

    if (testCompleted) {
      const percentage = questions.length > 0 ? Math.round((score / questions.length) * 100) : 0;
      return (
        <div className="max-w-lg mx-auto py-6 sm:py-10 px-3 sm:px-4 animate-in zoom-in-95 duration-300">
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-sm text-center">
            {isAutoSubmitted && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl p-3 mb-4 text-xs font-semibold flex items-center justify-center gap-2 animate-in fade-in duration-300 shadow-2xs">
                <Clock size={16} className="text-amber-600 shrink-0 animate-pulse" />
                <span>Time Expired — Your answers were submitted automatically.</span>
              </div>
            )}

            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-blue-100 shadow-2xs">
              <Trophy size={32} className="stroke-[2]" />
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-1">Test Completed!</h2>
            <p className="text-xs text-slate-500 font-medium mb-6 truncate">{activeTest.title}</p>

            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Your Score</span>
                <span className="text-2xl sm:text-3xl font-extrabold text-blue-600">{score}/{questions.length}</span>
              </div>
              <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4">
                <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block mb-1">Percentage</span>
                <span className="text-2xl sm:text-3xl font-extrabold text-emerald-700">{percentage}%</span>
              </div>
            </div>

            <div className="space-y-2.5">
              <button 
                onClick={() => {
                  setActiveTest(null);
                  setTestCompleted(false);
                  setIsAutoSubmitted(false);
                }}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white rounded-xl font-bold text-xs transition-all shadow-sm cursor-pointer"
              >
                Back to Tests Dashboard
              </button>
              <button 
                onClick={() => handleStartTest(activeTest)}
                className="w-full py-2.5 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl font-semibold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <RotateCcw size={14} /> Retake Test
              </button>
            </div>
          </div>
        </div>
      );
    }

    // Calculate progress percentage
    const progressPercent = questions.length > 0 ? Math.round(((currentQuestion + 1) / questions.length) * 100) : 0;
    const answeredCount = Object.keys(answers).length;

    return (
      <div className="max-w-2xl mx-auto space-y-4 animate-in slide-in-from-right-3 duration-200 pb-6">
        {/* Sticky Mobile Header bar with Timer & Progress */}
        <div className="sticky top-2 z-20 bg-white/95 backdrop-blur-md px-4 py-3 rounded-2xl border border-slate-200/80 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-blue-600 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-full">
                  Question {currentQuestion + 1} of {questions.length}
                </span>
                <span className="text-xs text-slate-500 font-medium hidden sm:inline">
                  • {answeredCount}/{questions.length} answered
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 mt-1 line-clamp-2">{formatTitleCase(activeTest.title)}</h3>
            </div>

            {/* Timer and Exit Controls */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Dynamic Live Countdown Timer */}
              <div 
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl font-mono text-xs font-bold transition-colors ${
                  timeLeft <= 60
                    ? "bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs ring-2 ring-rose-500/20"
                    : timeLeft <= 120
                    ? "bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs"
                    : "bg-slate-50 text-slate-700 border border-slate-200/90 shadow-2xs"
                }`}
                title="Time Remaining"
              >
                <Clock 
                  size={13} 
                  className={timeLeft <= 60 ? "text-rose-600" : timeLeft <= 120 ? "text-amber-600" : "text-slate-500"} 
                />
                <span>{formatTime(timeLeft)}</span>
              </div>

              <button 
                type="button"
                onClick={() => {
                  if (answeredCount > 0 && !confirmExit) {
                    setConfirmExit(true);
                    return;
                  }
                  setConfirmExit(false);
                  setActiveTest(null);
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-slate-100 text-slate-600 hover:text-slate-800 rounded-xl transition-colors cursor-pointer shrink-0"
                title="Exit test"
                aria-label="Exit test"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {confirmExit && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="text-amber-900 font-medium">Exit test? Your unsaved answers will be cleared.</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmExit(false)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-white border border-amber-200 text-slate-700 font-semibold cursor-pointer"
                >
                  Stay
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmExit(false);
                    setActiveTest(null);
                  }}
                  className="min-h-[36px] px-2.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                >
                  Exit
                </button>
              </div>
            </div>
          )}

          {/* Progress Bar (8px height + label below) */}
          <ProgressBar
            value={progressPercent}
            label={`${answeredCount}/${questions.length} ${pluralize(questions.length, "question")} answered`}
            rightLabel={`${progressPercent}% done`}
            barClassName="bg-blue-600"
          />
        </div>

        {/* Question card */}
        {questions.length > 0 && (
          <div 
            key={currentQuestion}
            className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4 animate-in fade-in duration-150"
          >
            <div className="flex items-start gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                {currentQuestion + 1}
              </span>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 leading-snug flex-1">
                {questions[currentQuestion].question_text}
              </h2>
            </div>

            {/* Options list */}
            <div className="space-y-2.5">
              {(questions[currentQuestion].options || []).map((opt: string, idx: number) => {
                const isSelected = answers[currentQuestion] === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectOption(idx)}
                    className={`group w-full min-h-[48px] flex items-center gap-3 p-3.5 rounded-xl border text-left text-sm transition-colors duration-150 cursor-pointer touch-manipulation ${
                      isSelected 
                        ? "border-blue-600 bg-blue-50/80 text-blue-950 font-semibold shadow-xs ring-2 ring-blue-500/20" 
                        : "border-slate-200/90 hover:border-blue-200 bg-white text-slate-700 hover:bg-slate-50/70"
                    }`}
                  >
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 transition-colors duration-150 ${
                      isSelected 
                        ? "bg-blue-600 text-white shadow-2xs" 
                        : "bg-slate-100 text-slate-600 group-hover:bg-blue-50 group-hover:text-blue-600"
                    }`}>
                      {isSelected ? (
                        <Check size={14} className="stroke-[2.5]" />
                      ) : (
                        String.fromCharCode(65 + idx)
                      )}
                    </div>
                    <span className="flex-1 leading-relaxed">{opt}</span>
                  </button>
                );
              })}
            </div>

            {/* Navigation Buttons */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-2">
              <button 
                type="button"
                disabled={currentQuestion === 0}
                onClick={() => setCurrentQuestion(prev => prev - 1)}
                className="btn-app-secondary px-4 text-xs"
              >
                <ArrowLeft size={14} /> Previous
              </button>

              {/* Quick Dots Navigator (sm+) */}
              <div className="hidden sm:flex items-center gap-1 max-w-[220px] overflow-x-auto py-1 scrollbar-none">
                {questions.map((_, qIdx) => (
                  <button
                    key={qIdx}
                    type="button"
                    onClick={() => setCurrentQuestion(qIdx)}
                    className={`w-7 h-7 rounded-md text-xs font-bold flex items-center justify-center transition-colors cursor-pointer ${
                      qIdx === currentQuestion
                        ? "bg-blue-600 text-white shadow-2xs"
                        : answers[qIdx] !== undefined
                        ? "bg-blue-100 text-blue-700"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                    title={`Question ${qIdx + 1}`}
                    aria-label={`Jump to question ${qIdx + 1}`}
                  >
                    {qIdx + 1}
                  </button>
                ))}
              </div>

              <button 
                type="button"
                onClick={handleNextQuestion}
                className={`min-h-[44px] px-5 py-2.5 rounded-xl font-bold text-xs transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer touch-manipulation ${
                  currentQuestion === questions.length - 1
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : "bg-blue-600 hover:bg-blue-700 text-white"
                }`}
              >
                <span>{currentQuestion === questions.length - 1 ? "Submit test" : "Next question"}</span>
                {currentQuestion === questions.length - 1 ? (
                  <CheckCircle2 size={14} />
                ) : (
                  <ArrowRight size={14} />
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const scoreStatus = getAttendanceStatus(stats.avgScore);

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <ScreenHeader
        title="Tests & Quizzes"
        subtitle={formatTitleCase(courseTitle)}
        backHref="/dashboard"
      />

      {/* Main 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column (8 of 12 cols): Banner + Metrics + Tabs + Filters + Tests */}
        <div className="lg:col-span-8 space-y-4">
          {/* Hero Banner Card (Desktop only) */}
          <div className="hidden sm:flex bg-gradient-to-r from-purple-50/70 via-indigo-50/50 to-blue-50/40 rounded-2xl border border-purple-100/70 p-4 sm:p-5 items-center justify-between gap-4 relative overflow-hidden shadow-2xs">
            <div className="flex items-center gap-3.5 z-10 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-purple-100/90 border border-purple-200/80 text-purple-600 flex items-center justify-center shrink-0 shadow-2xs">
                <CheckSquare size={22} className="stroke-[1.9]" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-slate-900 leading-tight">
                  Tests & Quizzes
                </h2>
                <p className="text-xs text-slate-600 mt-0.5 font-normal truncate">
                  Real assessments, chapter quizzes & live score tracking
                </p>
                {/* Auto Evaluation badge */}
                <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-slate-600 font-medium">
                  <span className="inline-flex items-center gap-1 bg-white/70 px-2 py-0.5 rounded-md border border-purple-100">
                    <CheckSquare size={12} className="text-purple-600" />
                    Auto Evaluation
                  </span>
                </div>
              </div>
            </div>

            {/* Right Graphic */}
            <div className="flex items-center pr-2 shrink-0 opacity-90">
              <div className="w-12 h-12 rounded-2xl bg-white/80 border border-purple-100 flex items-center justify-center text-purple-600 shadow-2xs">
                <Award size={26} />
              </div>
            </div>
          </div>

          {/* Mobile Quick Scheduled Spotlight Card */}
          {nextScheduledTest && (
            <div className="sm:hidden bg-gradient-to-r from-amber-500/10 via-amber-50/80 to-orange-50/50 border border-amber-200/90 rounded-2xl p-4 shadow-2xs space-y-2.5 animate-in fade-in duration-150">
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full ${
                  nextScheduledTest.status === "Live" 
                    ? "bg-rose-100 text-rose-700" 
                    : "text-amber-800 bg-amber-100/90"
                }`}>
                  {nextScheduledTest.status === "Live" ? (
                    <Radio size={12} className="text-rose-600" />
                  ) : (
                    <Calendar size={12} className="text-amber-700" />
                  )}
                  {nextScheduledTest.status === "Live" ? "Live Examination" : "Next Scheduled Test"}
                </span>
                {nextScheduledTest.scheduleChipText && (
                  <span className="text-xs font-bold text-amber-900 truncate">
                    {nextScheduledTest.scheduleChipText}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-bold text-slate-900 line-clamp-2">
                    {formatTitleCase(nextScheduledTest.title)}
                  </h4>
                  <p className="text-xs text-slate-600 truncate">
                    {formatTitleCase(nextScheduledTest.module)} • {nextScheduledTest.durationMinutes} min
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {nextScheduledTest.scheduleDate && (
                    <button
                      type="button"
                      onClick={() => exportTestToIcs(nextScheduledTest, (msg) => triggerToast(msg))}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-white border border-amber-200 rounded-xl text-amber-700 shadow-2xs touch-manipulation cursor-pointer"
                      title="Add to calendar"
                      aria-label="Add test to calendar"
                    >
                      <CalendarDays size={16} />
                    </button>
                  )}
                  {nextScheduledTest.status === "Live" ? (
                    <button
                      type="button"
                      onClick={() => handleStartTest(nextScheduledTest)}
                      className="min-h-[44px] px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-2xs flex items-center gap-1.5 touch-manipulation cursor-pointer"
                    >
                      <Play size={12} className="fill-white" /> Start test
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => triggerToast(nextScheduledTest.lockReason || `Opens at ${formatTime12h(nextScheduledTest.startTime) || "scheduled time"}`)}
                      className="min-h-[44px] px-3 bg-white border border-slate-200 text-slate-700 font-semibold text-xs rounded-xl shadow-2xs flex items-center gap-1.5 touch-manipulation cursor-pointer"
                    >
                      <Lock size={12} className="text-slate-500" />
                      <span>{formatTime12h(nextScheduledTest.startTime) || "Locked"}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Metric Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
            {/* Card 1 */}
            <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/80 p-3 sm:p-3.5 shadow-2xs flex items-center gap-2.5 sm:gap-3">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                <FileText size={16} className="stroke-[1.9]" />
              </div>
              <div className="min-w-0">
                <div className="text-lg sm:text-xl font-bold text-slate-900 leading-none">
                  {stats.total}
                </div>
                <div className="text-xs font-semibold text-slate-700 mt-1 truncate">
                  {pluralize(stats.total, "Test available", "Tests available")}
                </div>
              </div>
            </div>

            {/* Card 2 */}
            <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/80 p-3 sm:p-3.5 shadow-2xs flex items-center gap-2.5 sm:gap-3">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                <CheckCircle2 size={16} className="stroke-[1.9]" />
              </div>
              <div className="min-w-0">
                <div className="text-lg sm:text-xl font-bold text-slate-900 leading-none">
                  {stats.completed}
                </div>
                <div className="text-xs font-semibold text-slate-700 mt-1 truncate">
                  Tests given
                </div>
              </div>
            </div>

            {/* Card 3 */}
            <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/80 p-3 sm:p-3.5 shadow-2xs flex items-center gap-2.5 sm:gap-3">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center shrink-0">
                <Clock size={16} className="stroke-[1.9]" />
              </div>
              <div className="min-w-0">
                <div className="text-lg sm:text-xl font-bold text-slate-900 leading-none">
                  {stats.pending}
                </div>
                <div className="text-xs font-semibold text-slate-700 mt-1 truncate">
                  Tests pending
                </div>
              </div>
            </div>

            {/* Card 4 */}
            <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/80 p-3 sm:p-3.5 shadow-2xs flex items-center gap-2.5 sm:gap-3">
              <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                stats.completed === 0
                  ? "bg-slate-50 text-slate-600 border-slate-200"
                  : scoreStatus.iconBoxClass
              }`}>
                <BarChart3 size={16} className="stroke-[1.9]" />
              </div>
              <div className="min-w-0">
                <div className="text-lg sm:text-xl font-bold text-slate-900 leading-none">
                  {stats.completed === 0 ? "—" : `${stats.avgScore}%`}
                </div>
                <div className="text-xs font-semibold text-slate-700 mt-1 truncate">
                  Average score
                </div>
              </div>
            </div>
          </div>

          {/* Filter Tabs Bar */}
          <div className="flex items-center gap-1 sm:gap-2 border-b border-slate-200/80 pb-1 overflow-x-auto text-xs font-semibold scrollbar-none">
            <button
              type="button"
              onClick={() => setActiveTab("all")}
              className={`min-h-[44px] px-3 whitespace-nowrap transition-colors border-b-2 cursor-pointer flex items-center touch-manipulation ${
                activeTab === "all"
                  ? "border-blue-600 text-blue-600 font-bold"
                  : "border-transparent text-slate-600 hover:text-slate-800"
              }`}
            >
              All ({stats.total})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("scheduled")}
              className={`min-h-[44px] px-3 whitespace-nowrap transition-colors border-b-2 cursor-pointer flex items-center touch-manipulation ${
                activeTab === "scheduled"
                  ? "border-amber-600 text-amber-700 font-bold"
                  : "border-transparent text-slate-600 hover:text-slate-800"
              }`}
            >
              Scheduled ({stats.scheduledCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("pending")}
              className={`min-h-[44px] px-3 whitespace-nowrap transition-colors border-b-2 cursor-pointer flex items-center touch-manipulation ${
                activeTab === "pending" || activeTab === "upcoming"
                  ? "border-blue-600 text-blue-600 font-bold"
                  : "border-transparent text-slate-600 hover:text-slate-800"
              }`}
            >
              Pending ({stats.pending})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("completed")}
              className={`min-h-[44px] px-3 whitespace-nowrap transition-colors border-b-2 cursor-pointer flex items-center touch-manipulation ${
                activeTab === "completed"
                  ? "border-blue-600 text-blue-600 font-bold"
                  : "border-transparent text-slate-600 hover:text-slate-800"
              }`}
            >
              Completed ({stats.completed})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("practice")}
              className={`min-h-[44px] px-3 whitespace-nowrap transition-colors border-b-2 cursor-pointer flex items-center touch-manipulation ${
                activeTab === "practice"
                  ? "border-blue-600 text-blue-600 font-bold"
                  : "border-transparent text-slate-600 hover:text-slate-800"
              }`}
            >
              Practice ({stats.practiceCount})
            </button>
            {stats.mockCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab("mock")}
                className={`min-h-[44px] px-3 whitespace-nowrap transition-colors border-b-2 cursor-pointer flex items-center touch-manipulation ${
                  activeTab === "mock"
                    ? "border-blue-600 text-blue-600 font-bold"
                    : "border-transparent text-slate-600 hover:text-slate-800"
                }`}
              >
                Mocks ({stats.mockCount})
              </button>
            )}
          </div>

          {/* Search and Filters Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tests, quizzes..."
                className="w-full pl-10 pr-11 py-2.5 min-h-[44px] text-sm bg-white rounded-xl border border-slate-200/80 focus:outline-none focus:border-blue-500 text-slate-800 placeholder-slate-500 shadow-2xs"
              />
              {searchQuery && (
                <button 
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {availableModules.length > 0 && (
                <div className="relative flex-1 sm:flex-initial">
                  <select
                    value={selectedModule}
                    onChange={(e) => setSelectedModule(e.target.value)}
                    aria-label="Filter by module"
                    className="w-full sm:w-auto appearance-none bg-white text-xs font-medium text-slate-700 py-2.5 min-h-[44px] pl-3 pr-8 rounded-xl border border-slate-200/80 focus:outline-none focus:border-blue-500 shadow-2xs cursor-pointer max-w-full sm:max-w-[160px] truncate"
                  >
                    <option value="all">All modules</option>
                    {availableModules.map((m, idx) => (
                      <option key={idx} value={m}>{formatTitleCase(m)}</option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                </div>
              )}

              <div className="relative flex-1 sm:flex-initial">
                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  aria-label="Sort tests"
                  className="w-full sm:w-auto appearance-none bg-white text-xs font-medium text-slate-700 py-2.5 min-h-[44px] pl-3 pr-8 rounded-xl border border-slate-200/80 focus:outline-none focus:border-blue-500 shadow-2xs cursor-pointer truncate"
                >
                  <option value="newest">Newest</option>
                  <option value="marks">Top marks</option>
                  <option value="oldest">Name (A-Z)</option>
                </select>
                <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Test Cards List */}
          <div className="space-y-3">
            {filteredTests.length === 0 ? (
              activeTab === "scheduled" ? (
                <EmptyState
                  icon={<Calendar size={24} className="text-amber-600" />}
                  title="No scheduled tests"
                  description="Upcoming tests, online exams, and date-locked evaluations scheduled by your teacher will appear here."
                  actionLabel="View all tests"
                  onAction={() => setActiveTab("all")}
                />
              ) : (
                <EmptyState
                  icon={<PenTool size={24} className="text-indigo-600" />}
                  title={activeTab === "all" ? "No tests or quizzes available" : `No ${activeTab} tests found`}
                  description={searchQuery
                    ? "No test matching your search criteria. Try clearing your filters."
                    : "There are currently no assessments scheduled for your batch. Continue your course modules in the meantime."}
                  actionLabel={searchQuery ? "Clear search" : "Explore curriculum"}
                  actionHref={searchQuery ? undefined : "/curriculum"}
                  onAction={searchQuery ? () => { setSearchQuery(""); setSelectedModule("all"); } : undefined}
                />
              )
            ) : (
              filteredTests.map((test) => {
                let iconBg = "bg-blue-50 text-blue-600 border-blue-100";
                let IconComp = FileText;
                if (test.iconColor === "amber") {
                  iconBg = "bg-amber-50 text-amber-600 border-amber-100";
                  IconComp = Clock;
                } else if (test.iconColor === "purple") {
                  iconBg = "bg-purple-50 text-purple-600 border-purple-100";
                  IconComp = HelpCircle;
                } else if (test.iconColor === "emerald") {
                  iconBg = "bg-emerald-50 text-emerald-600 border-emerald-100";
                  IconComp = CheckCircle2;
                } else if (test.iconColor === "rose") {
                  iconBg = "bg-rose-50 text-rose-600 border-rose-100";
                  IconComp = Trophy;
                }

                const isCompleted = test.status === "Completed";
                const { cleanTitle, subtitleMod } = formatCleanTitle(test.title);
                const displayModule = formatTitleCase(subtitleMod || test.module);

                return (
                  <div
                    key={test.id}
                    className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-2xs hover:shadow-xs transition-shadow space-y-3 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-4"
                  >
                    {/* Top / Left: Icon + Title & Module */}
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 border ${iconBg}`}>
                        <IconComp size={18} className="stroke-[1.9]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                            {formatTitleCase(cleanTitle)}
                          </h3>
                          {test.status === "Live" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              <Radio size={10} className="text-rose-600 shrink-0" />
                              <span>Live now</span>
                            </span>
                          ) : test.scheduleChipText ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200/80">
                              <Calendar size={10} className="text-amber-600 shrink-0" />
                              <span>{test.scheduleChipText}</span>
                            </span>
                          ) : test.isScheduled && test.isLocked ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200/80">
                              <Calendar size={10} className="text-amber-600 shrink-0" />
                              <span>Upcoming</span>
                            </span>
                          ) : (
                            <span className={`px-2 py-0.5 rounded-md text-xs font-semibold border ${
                              test.type === "Mock Test" 
                                ? "bg-purple-50 text-purple-700 border-purple-100"
                                : test.type === "MCQ Practice"
                                ? "bg-indigo-50 text-indigo-700 border-indigo-100"
                                : "bg-blue-50 text-blue-700 border-blue-100"
                            }`}>
                              {test.type}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 font-medium truncate">
                          <span>{displayModule}</span>
                          <span className="hidden sm:inline text-slate-500"> • {test.description}</span>
                        </p>
                      </div>
                    </div>

                    {/* Bottom on mobile, Right on desktop: Metadata + Action */}
                    <div className="flex items-center justify-between sm:justify-end gap-2 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-slate-100/90 w-full sm:w-auto">
                      <div className="flex items-center gap-2 text-xs text-slate-600 font-medium flex-wrap">
                        <span className="flex items-center gap-1">
                          <FileText size={12} className="text-slate-500" />
                          <span>{test.questionsCount} {pluralize(test.questionsCount, "question")}</span>
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className="flex items-center gap-1">
                          <Clock size={12} className="text-slate-500" />
                          <span>{test.durationMinutes} min</span>
                        </span>
                        {test.dueText && (
                          <>
                            <span className="text-slate-300">•</span>
                            <span className={`flex items-center gap-1 ${
                              test.status === "Live"
                                ? "text-rose-700 font-bold"
                                : "text-amber-700 font-semibold"
                            }`}>
                              {test.dueText}
                            </span>
                          </>
                        )}
                        {isCompleted && test.scoreText && (
                          <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-xs border border-emerald-100">
                            {test.scoreText}
                          </span>
                        )}
                      </div>

                      {/* Action Buttons (>= 44px tap targets) */}
                      <div className="flex items-center gap-2 shrink-0">
                        {test.isScheduled && !isCompleted && test.scheduleDate && (test.isLocked || test.isLive) && (
                          <button
                            type="button"
                            onClick={() => exportTestToIcs(test, (msg) => triggerToast(msg))}
                            className="min-h-[44px] min-w-[44px] px-2.5 border border-amber-200 hover:border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer shadow-2xs"
                            title="Add to calendar"
                            aria-label="Add test to calendar"
                          >
                            <CalendarDays size={15} className="text-amber-700" />
                            <span className="hidden md:inline">Save</span>
                          </button>
                        )}

                        {isCompleted ? (
                          <button
                            type="button"
                            onClick={() => setViewingResult(test)}
                            className="btn-app-secondary px-3.5 text-xs"
                          >
                            <BarChart2 size={14} />
                            <span>View result</span>
                          </button>
                        ) : test.isLocked ? (
                          <button
                            type="button"
                            onClick={() => triggerToast(test.lockReason || `Opens on ${formatRelativeDate(test.scheduleDate)} at ${formatTime12h(test.startTime) || "scheduled time"}.`)}
                            className="min-h-[44px] px-3 bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-slate-200/90 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                            title={test.lockReason || "Locked until scheduled time"}
                          >
                            <Lock size={13} className="text-slate-500 shrink-0" />
                            <span>Opens {formatTime12h(test.startTime) || "soon"}</span>
                          </button>
                        ) : test.questionsCount === 0 ? (
                          <div
                            className="min-h-[44px] px-3 bg-slate-100 text-slate-600 border border-slate-200/80 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-not-allowed select-none"
                            title="Questions for this test have not been uploaded yet."
                          >
                            <HelpCircle size={13} />
                            <span>Pending</span>
                          </div>
                        ) : test.isLive ? (
                          <button
                            type="button"
                            onClick={() => handleStartTest(test)}
                            className="min-h-[44px] px-4 bg-gradient-to-r from-rose-600 to-red-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-rose-200/70 cursor-pointer"
                          >
                            <Radio size={13} className="text-white" />
                            <span>Start test</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStartTest(test)}
                            className="btn-app-primary px-4 text-xs"
                          >
                            <Play size={13} className="fill-white" />
                            <span>Start test</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column (4 of 12 cols): Real Performance + Upcoming Test + Recent Activity */}
        <div className="lg:col-span-4 space-y-4">
          {/* Card 1: Your Performance */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <BarChart3 size={16} className="text-blue-600" />
                <span>Your performance</span>
              </div>
              {stats.completed > 0 && (
                <span className={`px-2 py-0.5 rounded-md text-xs font-bold border ${scoreStatus.badgeClass}`}>
                  {scoreStatus.label}
                </span>
              )}
            </div>

            {/* Circular Donut Gauge & Average Score */}
            <div className="flex items-center gap-4 py-1">
              <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
                <svg className="w-16 h-16 -rotate-90" viewBox="0 0 36 36">
                  <path className="text-slate-100" strokeWidth="3.5" stroke="currentColor" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                  <path 
                    className={`${stats.completed > 0 ? scoreStatus.textClass : "text-slate-300"} transition-all duration-300`} 
                    strokeDasharray={`${stats.avgScore}, 100`} 
                    strokeWidth="3.5" 
                    strokeLinecap="round" 
                    stroke="currentColor" 
                    fill="none" 
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <span className="absolute text-sm font-bold text-slate-900">{stats.avgScore}%</span>
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 leading-tight">
                  Average score
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  {stats.completed > 0 ? `Based on ${stats.completed} ${pluralize(stats.completed, "test")}` : "No completed tests yet"}
                </div>
              </div>
            </div>

            {/* Performance Stats List */}
            <div className="space-y-2.5 pt-2.5 border-t border-slate-100 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-slate-600">
                  <ShieldCheck size={14} className="text-blue-600" />
                  <span>Highest score</span>
                </div>
                <span className="font-bold text-slate-900">
                  {stats.highestScore !== null ? `${stats.highestScore}%` : "—"}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-slate-600">
                  <Target size={14} className="text-blue-600" />
                  <span>Lowest score</span>
                </div>
                <span className="font-bold text-slate-900">
                  {stats.lowestScore !== null ? `${stats.lowestScore}%` : "—"}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-slate-600">
                  <CheckCircle2 size={14} className="text-blue-600" />
                  <span>Tests passed (≥50%)</span>
                </div>
                <span className="font-bold text-slate-900">
                  {stats.passedCount} / {stats.total} {pluralize(stats.total, "test")}
                </span>
              </div>
            </div>
          </div>

          {/* Card 2: Active or Scheduled Test */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <Calendar size={16} className="text-blue-600" />
              <span>{upcomingTest?.isLocked ? "Next upcoming exam" : "Active assessment"}</span>
            </div>

            {upcomingTest ? (
              <div className="space-y-3">
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 space-y-2">
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 border border-amber-100">
                      <Clock size={15} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold text-slate-900 line-clamp-2">
                        {formatTitleCase(formatCleanTitle(upcomingTest.title).cleanTitle)}
                      </h4>
                      <p className="text-xs text-slate-600 mt-0.5 truncate">
                        {formatTitleCase(formatCleanTitle(upcomingTest.title).subtitleMod || upcomingTest.module)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-600 pt-1">
                    <div className="flex items-center gap-1">
                      <FileText size={12} className="text-slate-500" />
                      <span>{upcomingTest.questionsCount} {pluralize(upcomingTest.questionsCount, "question")}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Clock size={12} className="text-slate-500" />
                      <span>{upcomingTest.durationMinutes} min</span>
                    </div>
                  </div>
                </div>

                {upcomingTest.questionsCount === 0 ? (
                  <div
                    className="w-full min-h-[44px] bg-slate-100 text-slate-600 border border-slate-200/80 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 cursor-not-allowed select-none"
                    title="Questions for this test have not been uploaded yet."
                  >
                    <HelpCircle size={14} />
                    <span>Questions pending</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleStartTest(upcomingTest)}
                    className="btn-app-primary w-full text-xs"
                  >
                    <Play size={14} fill="currentColor" /> Start test now
                  </button>
                )}
              </div>
            ) : (
              <div className="py-4 text-center text-xs text-slate-600 font-medium bg-slate-50/70 rounded-xl border border-slate-100">
                <CheckCircle2 size={20} className="mx-auto mb-1.5 text-emerald-600" />
                All caught up! No pending tests.
              </div>
            )}
          </div>

          {/* Card 3: Recent Activity */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs space-y-3">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <Clock size={16} className="text-blue-600" />
              <span>Recent activity</span>
            </div>

            {recentActivities.length > 0 ? (
              <div className="space-y-3 text-xs">
                {recentActivities.map((act) => (
                  <div key={act.id} className="flex items-start gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-slate-800 line-clamp-2">
                        {formatTitleCase(act.title)}
                      </div>
                      <div className="text-xs text-emerald-700 font-medium">
                        {act.scoreText || `Score: ${act.scoreValue}/${act.totalQuestions}`}
                      </div>
                      {act.completedAt && (
                        <div className="text-xs text-slate-500 mt-0.5">
                          {formatRelativeDate(act.completedAt)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-600 py-3 text-center">
                No recent test attempts yet.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* View Result Modal (Responsive bottom sheet on mobile) */}
      {viewingResult && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 p-4 sm:p-6 max-w-md w-full shadow-xl space-y-4 max-h-[90vh] overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                  <CheckCircle2 size={12} /> Completed
                </span>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 mt-1.5 line-clamp-2">
                  {formatTitleCase(viewingResult.title)}
                </h3>
                <p className="text-xs text-slate-600 truncate">{formatTitleCase(viewingResult.module)}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewingResult(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                aria-label="Close result modal"
              >
                <X size={18} />
              </button>
            </div>

            {/* Score & Gauge Display */}
            <div className="bg-emerald-50/70 border border-emerald-100 rounded-2xl p-3.5 sm:p-4 flex items-center justify-around">
              <div className="text-center">
                <span className="text-xs font-bold text-slate-600 block">Score</span>
                <span className="text-xl sm:text-2xl font-black text-slate-900">
                  {viewingResult.scoreValue ?? 0} / {viewingResult.totalQuestions}
                </span>
              </div>
              <div className="h-10 w-[1px] bg-emerald-200/60" />
              <div className="text-center">
                <span className="text-xs font-bold text-emerald-700 block">Percentage</span>
                <span className="text-xl sm:text-2xl font-black text-emerald-700">
                  {viewingResult.totalQuestions > 0 ? Math.round(((viewingResult.scoreValue || 0) / viewingResult.totalQuestions) * 100) : 0}%
                </span>
              </div>
              <div className="h-10 w-[1px] bg-emerald-200/60" />
              <div className="text-center">
                <span className="text-xs font-bold text-slate-600 block">Status</span>
                <span className="text-xs sm:text-sm font-bold text-emerald-700 flex items-center justify-center gap-1 mt-1">
                  <Check size={14} /> Passed
                </span>
              </div>
            </div>

            {/* Performance Details List */}
            <div className="space-y-2 text-xs border-t border-slate-100 pt-3 text-slate-600">
              <div className="flex justify-between py-1">
                <span className="text-slate-600">Total questions</span>
                <span className="font-semibold text-slate-900">{viewingResult.totalQuestions} {pluralize(viewingResult.totalQuestions, "question")}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-600">Duration</span>
                <span className="font-semibold text-slate-900">{viewingResult.durationMinutes} {pluralize(viewingResult.durationMinutes, "minute")}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-600">Evaluation mode</span>
                <span className="font-semibold text-blue-600">Automated scoring</span>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-2 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setViewingResult(null);
                  handleStartTest(viewingResult);
                }}
                className="btn-app-secondary flex-1 text-xs"
              >
                <RotateCcw size={14} /> Retake test
              </button>
              <button
                type="button"
                onClick={() => setViewingResult(null)}
                className="btn-app-primary flex-1 text-xs"
              >
                Close result
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification (above bottom nav on mobile) */}
      {toastMessage && (
        <div className="fixed bottom-[calc(84px+env(safe-area-inset-bottom))] left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 bg-slate-900/95 text-white px-4 py-3 rounded-2xl shadow-xl text-xs font-semibold flex items-center justify-between gap-3 animate-in fade-in duration-150 border border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
            <span className="truncate">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-slate-800 rounded-xl text-slate-300 hover:text-white shrink-0 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
