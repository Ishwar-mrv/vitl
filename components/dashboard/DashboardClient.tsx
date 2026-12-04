"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { getOfflineData, saveOfflineData, OFFLINE_KEYS } from "@/lib/offline-store";
import {
  pluralize,
  formatTitleCase,
  formatTime12h,
  formatRelativeDate,
  getAttendanceStatus,
} from "@/lib/ui-helpers";
import { ProgressBar } from "@/components/ui/MobilePrimitives";
import {
  BookOpen,
  Award,
  Calendar,
  CheckCircle2,
  PlayCircle,
  FileText,
  BarChart3,
  Clock,
  ChevronRight,
  LayoutGrid,
  Laptop,
  Layers,
  Building,
  Trophy,
  FileCheck,
  CheckSquare,
  Sparkles,
  Quote,
  Box,
  Monitor,
  Play,
  ArrowRight,
  AlertTriangle
} from "lucide-react";

interface DashboardClientProps {
  student: any;
  mainCourse: any;
  otherCourses: any[];
  enrolledCourses?: { 
    id: string; 
    title: string; 
    code?: string; 
    batch?: string | null;
    nextLessonId?: string | null;
    progress: number; 
    totalLessons?: number; 
    completedLessons?: number 
  }[];
  recentAssignments?: { id: string; title: string; module?: string; status: string; dueDate?: string }[];
  attendanceStats?: { total: number; present: number; percentage: number };
  certificatesCount?: number;
  stats: {
    completedCount: number;
    totalLessonsCount: number;
    progressPercentage: number;
    remainingCount: number;
    completedClasses?: number;
    totalClasses?: number;
    completedQuizzes?: number;
    totalQuizzes?: number;
    completedAssignments?: number;
    totalAssignments?: number;
    completedProjects?: number;
    totalProjects?: number;
  };
  nextLesson?: any;
  isLessonScheduledToday?: boolean;
  isNextLessonLocked?: boolean;
  nextScheduledClass?: { lesson: any; schedule: any } | null;
  upcomingEvents?: any[];
  recentActivities?: any[];
  notifications?: any[];
  streak?: number;
  progressHistory?: { date: string; count: number }[];
  activityHistory?: { date: string; active_seconds: number }[];
}

export default function DashboardClient({
  student: initialStudent,
  mainCourse: initialMainCourse,
  otherCourses: initialOtherCourses = [],
  enrolledCourses: initialEnrolledCourses = [],
  recentAssignments: initialRecentAssignments = [],
  attendanceStats: initialAttendanceStats = { total: 0, present: 0, percentage: 0 },
  certificatesCount: initialCertificatesCount = 0,
  stats: initialStats,
  nextLesson: initialNextLesson,
  nextScheduledClass: initialNextScheduledClass,
  upcomingEvents: initialUpcomingEvents = [],
  recentActivities: initialRecentActivities = []
}: DashboardClientProps) {
  // Safe offline hydration inside useEffect to prevent React 19 hydration mismatch
  const [cachedData, setCachedData] = useState<any>(null);

  useEffect(() => {
    if (!initialStudent) {
      const cached = getOfflineData<any>(OFFLINE_KEYS.DASHBOARD);
      if (cached) {
        setCachedData(cached);
      }
    }
  }, [initialStudent]);

  const student = initialStudent || cachedData?.student;
  const mainCourse = initialMainCourse || cachedData?.mainCourse;
  const otherCourses = (initialOtherCourses && initialOtherCourses.length > 0) ? initialOtherCourses : (cachedData?.otherCourses || []);
  const enrolledCourses = (initialEnrolledCourses && initialEnrolledCourses.length > 0) ? initialEnrolledCourses : (cachedData?.enrolledCourses || []);
  const recentAssignments = (initialRecentAssignments && initialRecentAssignments.length > 0) ? initialRecentAssignments : (cachedData?.recentAssignments || []);
  const attendanceStats = initialAttendanceStats?.total > 0 ? initialAttendanceStats : (cachedData?.attendanceStats || initialAttendanceStats);
  const certificatesCount = initialCertificatesCount || cachedData?.certificatesCount || 0;
  const stats = initialStats || cachedData?.stats;
  const nextLesson = initialNextLesson || cachedData?.nextLesson;
  const nextScheduledClass = initialNextScheduledClass || cachedData?.nextScheduledClass;
  const upcomingEvents = (initialUpcomingEvents && initialUpcomingEvents.length > 0) ? initialUpcomingEvents : (cachedData?.upcomingEvents || []);
  const recentActivities = (initialRecentActivities && initialRecentActivities.length > 0) ? initialRecentActivities : (cachedData?.recentActivities || []);

  // Save to offline store whenever valid server data is provided
  useEffect(() => {
    if (initialStudent && initialStats) {
      saveOfflineData(OFFLINE_KEYS.DASHBOARD, {
        student: initialStudent,
        mainCourse: initialMainCourse,
        otherCourses: initialOtherCourses,
        enrolledCourses: initialEnrolledCourses,
        recentAssignments: initialRecentAssignments,
        attendanceStats: initialAttendanceStats,
        certificatesCount: initialCertificatesCount,
        stats: initialStats,
        nextLesson: initialNextLesson,
        nextScheduledClass: initialNextScheduledClass,
        upcomingEvents: initialUpcomingEvents,
        recentActivities: initialRecentActivities,
      });
    }
  }, [
    initialStudent,
    initialMainCourse,
    initialOtherCourses,
    initialEnrolledCourses,
    initialRecentAssignments,
    initialAttendanceStats,
    initialCertificatesCount,
    initialStats,
    initialNextLesson,
    initialNextScheduledClass,
    initialUpcomingEvents,
    initialRecentActivities
  ]);

  // Safe client time state so 15-minute class join window never mismatches SSR
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const studentName = student?.name || "Student";

  // Pure real metrics calculated 100% from Supabase (zero mock / benchmark overrides)
  const totalCourses = enrolledCourses && enrolledCourses.length > 0
    ? enrolledCourses.length
    : (mainCourse ? otherCourses.length + 1 : 0);
  const completedLessons = stats?.completedCount || 0;
  const totalLessons = stats?.totalLessonsCount || 0;
  const totalAssignments = stats?.totalAssignments || 0;
  const submittedAssignments = stats?.completedAssignments || 0;
  const totalTests = stats?.totalQuizzes || 0;
  const completedTests = stats?.completedQuizzes || 0;
  const certificatesEarned = certificatesCount || 0;
  const attendancePct = attendanceStats?.percentage || 0;
  const attendancePresent = attendanceStats?.present || 0;
  const attendanceTotal = attendanceStats?.total || 0;

  // Group upcoming class sessions with the same normalized title + date + time into one row
  const rawUpcomingClasses = (upcomingEvents || []).filter((e: any) => {
    const t = (e.type || "").toLowerCase();
    return t === "class" || t === "lecture" || t === "video";
  });

  const upcomingClasses = Array.from(
    rawUpcomingClasses.reduce((map: Map<string, any>, item: any) => {
      const dateStr = String(item.event_date || item.date || "").trim();
      const timeLabel = formatTime12h(item.start_time || "9:00 AM");
      const key = `${(item.title || "").trim().toLowerCase()}|${dateStr}|${timeLabel}`;
      if (!map.has(key)) {
        map.set(key, { ...item, sessionCount: 1 });
      } else {
        const existing = map.get(key);
        map.set(key, { ...existing, sessionCount: (existing.sessionCount || 1) + 1 });
      }
      return map;
    }, new Map<string, any>()).values()
  ).slice(0, 3);

  const upcomingTests = (upcomingEvents || []).filter((e: any) => {
    const t = (e.type || "").toLowerCase();
    return t === "quiz" || t === "test" || t === "mcq";
  }).slice(0, 3);

  // Single progress formula used everywhere: Math.round((completedLessons / totalLessons) * 100)
  const overallProgressPct = totalLessons > 0
    ? Math.min(100, Math.max(0, Math.round((completedLessons / totalLessons) * 100)))
    : Math.min(100, Math.max(0, stats?.progressPercentage || 0));
  const remainingLessonsCount = stats?.remainingCount ?? Math.max(0, totalLessons - completedLessons);

  const attendanceStatus = getAttendanceStatus(attendancePct);

  const getClassJoinState = (dateInput?: string, timeInput?: string) => {
    const timeLabel = formatTime12h(timeInput || "9:00 AM") || "9:00 AM";
    if (!nowMs || !dateInput) {
      return { canJoin: false, label: `Starts at ${timeLabel}` };
    }
    try {
      const dateOnly = String(dateInput).trim().split("T")[0];
      let hours = 9;
      let minutes = 0;
      const m12 = String(timeInput || "").trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
      const m24 = String(timeInput || "").trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
      if (m12) {
        hours = parseInt(m12[1], 10) % 12;
        if (m12[3].toUpperCase() === "PM") hours += 12;
        minutes = parseInt(m12[2], 10);
      } else if (m24) {
        hours = parseInt(m24[1], 10);
        minutes = parseInt(m24[2], 10);
      }
      const startDt = new Date(`${dateOnly}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00`);
      const diffMinutes = (startDt.getTime() - nowMs) / 60000;
      // Show Join class only when class is live (within 60 mins after start) or starts within 15 minutes
      if (diffMinutes <= 15 && diffMinutes >= -60) {
        return { canJoin: true, label: "Join class" };
      }
      return { canJoin: false, label: `Starts at ${timeLabel}` };
    } catch {
      return { canJoin: false, label: `Starts at ${timeLabel}` };
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* 1. Welcome Banner Card (Dark gradient #16223A -> #0F1A33 with blue glow) */}
      <div className="welcome-banner p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative overflow-hidden">
        {/* Left Side: Welcome Greeting */}
        <div className="z-10 max-w-lg">
          <h1
            className="text-xl sm:text-2xl md:text-3xl font-bold leading-tight tracking-tight"
            style={{ color: "var(--banner-title)" }}
          >
            Welcome back, <br className="hidden sm:inline" />
            <span>{studentName}!</span>
          </h1>
          <p className="text-xs sm:text-sm font-normal mt-1.5 leading-relaxed text-[#CBD5E1]">
            Keep learning, keep practicing and move closer to your goals.
          </p>
        </div>

        {/* Center Illustration */}
        <div className="hidden xl:flex items-center justify-center shrink-0 opacity-95" aria-hidden="true">
          <svg className="w-48 h-28" viewBox="0 0 220 120" fill="none">
            <circle cx="110" cy="65" r="50" fill="rgba(31, 95, 255, 0.16)" />
            <g transform="translate(85, 15)">
              <circle cx="10" cy="10" r="9" fill="rgba(245, 158, 11, 0.2)" stroke="#F59E0B" strokeWidth="1.2" />
              <path d="M7 14H13" stroke="#FBBF24" strokeWidth="1.2" />
              <path d="M10 2V5" stroke="#F59E0B" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M4 5L6 7" stroke="#F59E0B" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M16 5L14 7" stroke="#F59E0B" strokeWidth="1.2" strokeLinecap="round" />
            </g>
            <g transform="translate(155, 20)">
              <rect x="0" y="0" width="26" height="20" rx="3" fill="#16223A" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
              <rect x="5" y="11" width="3.5" height="5" rx="1" fill="#1F5FFF" />
              <rect x="11" y="7" width="3.5" height="9" rx="1" fill="#22C55E" />
              <rect x="17" y="4" width="3.5" height="12" rx="1" fill="#818CF8" />
            </g>
            <path d="M52 82C48 72 54 62 60 62C66 62 70 72 68 82" stroke="#22C55E" strokeWidth="3" strokeLinecap="round" />
            <path d="M60 62V92" stroke="#16A34A" strokeWidth="2.5" />
            <path d="M54 92H66L64 105H56L54 92Z" fill="#FDE68A" stroke="#F59E0B" strokeWidth="1.5" />
            <path d="M96 46C96 35 106 32 116 32C126 32 134 36 134 46C134 50 131 52 131 52L100 52C100 52 96 49 96 46Z" fill="#0B1120" />
            <circle cx="115" cy="50" r="14" fill="#FCD34D" />
            <path d="M92 105C92 82 101 74 115 74C129 74 138 82 138 105H92Z" fill="#1F5FFF" />
            <rect x="96" y="84" width="38" height="24" rx="3" fill="#0B1120" stroke="#475569" strokeWidth="1.5" />
            <circle cx="115" cy="96" r="2.5" fill="#60A5FA" />
            <rect x="88" y="106" width="54" height="4" rx="2" fill="#475569" />
          </svg>
        </div>

        {/* Right Floating Card: Motivational Quote (uses var(--surface-2), light text, max 2 lines) */}
        <div
          className="hidden md:flex flex-col rounded-[14px] border p-4 w-full md:w-[270px] shrink-0"
          style={{
            backgroundColor: "var(--surface-2)",
            borderColor: "var(--border)",
          }}
        >
          <div className="text-xl font-serif font-bold leading-none mb-1" style={{ color: "var(--primary)" }}>
            “
          </div>
          <p className="text-xs font-semibold leading-snug line-clamp-2" style={{ color: "var(--text)" }}>
            Small daily progress leads to big results.
          </p>
          <div className="flex justify-end mt-3">
            <div className="w-8 h-1 rounded-full" style={{ backgroundColor: "var(--primary)" }} />
          </div>
        </div>
      </div>

      {/* 2. Top Metric Cards Row (2 cols mobile, 2x3 tablet, 3x2 desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* Card 1: Courses enrolled */}
        <Link
          href="/courses"
          className="dashboard-card p-4 sm:p-6 min-w-[140px] flex items-center gap-3.5 transition-colors hover:border-[var(--primary)]"
        >
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "color-mix(in srgb, var(--success) 14%, transparent)",
              color: "var(--success)",
            }}
          >
            <BookOpen size={20} className="stroke-[1.9]" />
          </div>
          <div className="min-w-0">
            <div className="text-xl sm:text-2xl font-bold leading-none tabular-nums" style={{ color: "var(--text)" }}>
              {totalCourses}
            </div>
            <div className="text-xs sm:text-sm font-semibold mt-1.5 leading-snug" style={{ color: "var(--text)" }}>
              Courses enrolled
            </div>
            <div className="text-xs mt-0.5 leading-snug" style={{ color: "var(--text-muted)" }}>
              Active curriculum
            </div>
          </div>
        </Link>

        {/* Card 2: Lessons completed */}
        <Link
          href="/curriculum"
          className="dashboard-card p-4 sm:p-6 min-w-[140px] flex items-center gap-3.5 transition-colors hover:border-[var(--primary)]"
        >
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "color-mix(in srgb, var(--primary) 14%, transparent)",
              color: "var(--primary)",
            }}
          >
            <PlayCircle size={20} className="stroke-[1.9]" />
          </div>
          <div className="min-w-0">
            <div className="text-xl sm:text-2xl font-bold leading-none tabular-nums" style={{ color: "var(--text)" }}>
              {completedLessons} / {totalLessons}
            </div>
            <div className="text-xs sm:text-sm font-semibold mt-1.5 leading-snug" style={{ color: "var(--text)" }}>
              Lessons completed
            </div>
            <div className="text-xs mt-0.5 leading-snug tabular-nums" style={{ color: "var(--text-muted)" }}>
              {overallProgressPct}% overall
            </div>
          </div>
        </Link>

        {/* Card 3: Assignments submitted */}
        <Link
          href="/assignments"
          className="dashboard-card p-4 sm:p-6 min-w-[140px] flex items-center gap-3.5 transition-colors hover:border-[var(--primary)]"
        >
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "color-mix(in srgb, var(--accent-indigo) 14%, transparent)",
              color: "var(--accent-indigo)",
            }}
          >
            <FileText size={20} className="stroke-[1.9]" />
          </div>
          <div className="min-w-0">
            <div className="text-xl sm:text-2xl font-bold leading-none tabular-nums" style={{ color: "var(--text)" }}>
              {submittedAssignments} / {totalAssignments}
            </div>
            <div className="text-xs sm:text-sm font-semibold mt-1.5 leading-snug" style={{ color: "var(--text)" }}>
              Assignments submitted
            </div>
            <div className="text-xs mt-0.5 leading-snug" style={{ color: "var(--text-muted)" }}>
              {totalAssignments === 0 ? "No pending tasks" : `${Math.max(0, totalAssignments - submittedAssignments)} remaining`}
            </div>
          </div>
        </Link>

        {/* Card 4: Tests attempted */}
        <Link
          href="/tests"
          className="dashboard-card p-4 sm:p-6 min-w-[140px] flex items-center gap-3.5 transition-colors hover:border-[var(--primary)]"
        >
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "color-mix(in srgb, var(--danger) 14%, transparent)",
              color: "var(--danger)",
            }}
          >
            <CheckSquare size={20} className="stroke-[1.9]" />
          </div>
          <div className="min-w-0">
            <div className="text-xl sm:text-2xl font-bold leading-none tabular-nums" style={{ color: "var(--text)" }}>
              {completedTests} / {totalTests}
            </div>
            <div className="text-xs sm:text-sm font-semibold mt-1.5 leading-snug" style={{ color: "var(--text)" }}>
              Tests attempted
            </div>
            <div className="text-xs mt-0.5 leading-snug tabular-nums" style={{ color: "var(--text-muted)" }}>
              {totalTests === 0 ? "No tests scheduled" : `${Math.max(0, totalTests - completedTests)} remaining`}
            </div>
          </div>
        </Link>

        {/* Card 5: Certificates earned */}
        <Link
          href="/certificates"
          className="dashboard-card p-4 sm:p-6 min-w-[140px] flex items-center gap-3.5 transition-colors hover:border-[var(--primary)]"
        >
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "color-mix(in srgb, var(--warning) 14%, transparent)",
              color: "var(--warning)",
            }}
          >
            <Trophy size={20} className="stroke-[1.9]" />
          </div>
          <div className="min-w-0">
            <div className="text-xl sm:text-2xl font-bold leading-none tabular-nums" style={{ color: "var(--text)" }}>
              {certificatesEarned}
            </div>
            <div className="text-xs sm:text-sm font-semibold mt-1.5 leading-snug" style={{ color: "var(--text)" }}>
              Certificates earned
            </div>
            <div className="text-xs mt-0.5 leading-snug" style={{ color: "var(--text-muted)" }}>
              {certificatesEarned > 0 ? "Verified awards ready" : "Complete a course to earn one"}
            </div>
          </div>
        </Link>

        {/* Card 6: Attendance */}
        <Link
          href="/attendance"
          className="dashboard-card p-4 sm:p-6 min-w-[140px] flex items-center gap-3.5 transition-colors hover:border-[var(--primary)]"
        >
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: `color-mix(in srgb, ${attendanceStatus.accentColor} 14%, transparent)`,
              color: attendanceStatus.accentColor,
            }}
          >
            <Calendar size={20} className="stroke-[1.9]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xl sm:text-2xl font-bold leading-none tabular-nums" style={{ color: attendanceStatus.accentColor }}>
                {attendancePct}%
              </span>
              {attendanceStatus.isBelowTarget ? (
                <span
                  className="inline-flex items-center gap-1 text-xs font-semibold px-1.5 py-0.5 rounded-md"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${attendanceStatus.accentColor} 14%, transparent)`,
                    color: attendanceStatus.accentColor,
                  }}
                >
                  <AlertTriangle size={12} aria-hidden="true" />
                  <span>Below 75%</span>
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1 text-xs font-semibold px-1.5 py-0.5 rounded-md"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--success) 14%, transparent)",
                    color: "var(--success)",
                  }}
                >
                  <CheckCircle2 size={12} aria-hidden="true" />
                  <span>On track</span>
                </span>
              )}
            </div>
            <div className="text-xs sm:text-sm font-semibold mt-1.5 leading-snug" style={{ color: "var(--text)" }}>
              Attendance
            </div>
            <div className="text-xs mt-0.5 leading-snug tabular-nums" style={{ color: "var(--text-muted)" }}>
              {attendancePresent} of {attendanceTotal} classes
            </div>
          </div>
        </Link>
      </div>

      {/* 3. Main 3-Column Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Column 1 (4 of 12 cols): My Courses + Recent Assignments */}
        <div className="lg:col-span-4 space-y-6">
          {/* Card A: My Courses */}
          <div className="dashboard-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm" style={{ color: "var(--text)" }}>
                <BookOpen size={17} style={{ color: "var(--primary)" }} />
                <span>My Courses</span>
              </div>
              <Link
                href="/courses"
                className="min-h-[44px] inline-flex items-center px-2 -mr-2 text-xs font-semibold hover:underline touch-manipulation"
                style={{ color: "var(--primary)" }}
              >
                View all
              </Link>
            </div>

            <div className="space-y-4">
              {enrolledCourses && enrolledCourses.length > 0 ? (
                enrolledCourses.slice(0, 3).map((c: any, idx: number) => {
                  // Single progress formula used everywhere: Math.round((completedLessons / totalLessons) * 100)
                  const coursePct = c.totalLessons
                    ? Math.round(((c.completedLessons || 0) / c.totalLessons) * 100)
                    : Math.round(c.progress || 0);

                  return (
                    <div
                      key={c.id || idx}
                      className={`flex flex-col gap-3 ${idx > 0 ? "border-t pt-4" : ""}`}
                      style={idx > 0 ? { borderColor: "var(--border)" } : undefined}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                            style={{
                              backgroundColor: "color-mix(in srgb, var(--primary) 14%, transparent)",
                              color: "var(--primary)",
                            }}
                          >
                            <BookOpen size={18} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="text-sm font-bold line-clamp-2 leading-snug" style={{ color: "var(--text)" }}>
                              {formatTitleCase(c.title)}
                            </h4>
                            <p className="text-xs font-medium truncate mt-0.5" style={{ color: "var(--text-muted)" }}>
                              This course • {c.batch ? c.batch : (c.code && !c.code.includes("-") ? c.code : "Curriculum")}
                            </p>
                          </div>
                        </div>

                        <Link
                          href={c.nextLessonId ? `/curriculum?course=${c.id}&lessonId=${c.nextLessonId}` : `/curriculum?course=${c.id}`}
                          className="btn-app-primary px-3 py-2 text-xs flex items-center gap-1.5 shrink-0"
                        >
                          <Play size={12} className="fill-current" />
                          <span>Continue</span>
                        </Link>
                      </div>

                      <ProgressBar
                        value={coursePct}
                        label={c.totalLessons ? `This course: ${c.completedLessons || 0}/${c.totalLessons} lessons` : "This course"}
                        rightLabel={`${coursePct}%`}
                      />
                    </div>
                  );
                })
              ) : (
                <div
                  className="p-5 text-center space-y-2 rounded-[14px] border border-dashed"
                  style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)" }}
                >
                  <p className="text-sm font-semibold" style={{ color: "var(--text)" }}>No active course enrollments</p>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>Enroll in a course to start your learning journey.</p>
                  <Link
                    href="/courses"
                    className="btn-app-secondary inline-flex items-center gap-1.5 text-xs mt-1"
                  >
                    <span>Browse courses</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* Card B: Recent Assignments */}
          <div className="dashboard-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm" style={{ color: "var(--text)" }}>
                <FileText size={17} style={{ color: "var(--primary)" }} />
                <span>Recent Assignments</span>
              </div>
              <Link
                href="/assignments"
                className="min-h-[44px] inline-flex items-center px-2 -mr-2 text-xs font-semibold hover:underline touch-manipulation"
                style={{ color: "var(--primary)" }}
              >
                View all
              </Link>
            </div>

            <div className="space-y-3">
              {recentAssignments && recentAssignments.length > 0 ? (
                recentAssignments.slice(0, 3).map((a: any, idx: number) => (
                  <Link
                    key={a.id || idx}
                    href="/assignments"
                    className={`min-h-[44px] flex items-center justify-between gap-2.5 p-2 rounded-xl transition-colors hover:bg-[var(--surface-2)] ${idx > 0 ? "border-t pt-3" : ""}`}
                    style={idx > 0 ? { borderColor: "var(--border)" } : undefined}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: "color-mix(in srgb, var(--primary) 14%, transparent)",
                          color: "var(--primary)",
                        }}
                      >
                        <FileText size={16} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold line-clamp-2 leading-snug" style={{ color: "var(--text)" }}>
                          {formatTitleCase(a.title)}
                        </h4>
                        <p className="text-xs truncate mt-0.5" style={{ color: "var(--text-muted)" }}>
                          {formatTitleCase(a.module)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold"
                        style={
                          a.status === "submitted"
                            ? {
                                backgroundColor: "color-mix(in srgb, var(--success) 14%, transparent)",
                                color: "var(--success)",
                              }
                            : {
                                backgroundColor: "color-mix(in srgb, var(--warning) 14%, transparent)",
                                color: "var(--warning)",
                              }
                        }
                      >
                        {a.status === "submitted" ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                        {a.status === "submitted" ? "Submitted" : "Pending"}
                      </span>
                      {a.dueDate && (
                        <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>Due: {formatRelativeDate(a.dueDate)}</p>
                      )}
                    </div>
                  </Link>
                ))
              ) : (
                <div
                  className="p-5 text-center space-y-2 rounded-[14px] border border-dashed"
                  style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)" }}
                >
                  <div className="flex items-center justify-center gap-1.5 text-sm font-bold" style={{ color: "var(--text)" }}>
                    <CheckCircle2 size={16} style={{ color: "var(--success)" }} className="shrink-0" />
                    <span>All caught up</span>
                  </div>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>No pending assignments right now.</p>
                  <Link
                    href="/assignments"
                    className="btn-app-secondary inline-flex items-center gap-1.5 text-xs mt-1"
                  >
                    <span>View assignments</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Column 2 (4 of 12 cols): Upcoming Classes + Upcoming Tests */}
        <div className="lg:col-span-4 space-y-6">
          {/* Card C: Upcoming Classes */}
          <div className="dashboard-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm" style={{ color: "var(--text)" }}>
                <Calendar size={17} style={{ color: "var(--primary)" }} />
                <span>Upcoming Classes</span>
              </div>
              <Link
                href="/calendar"
                className="min-h-[44px] inline-flex items-center px-2 -mr-2 text-xs font-semibold hover:underline touch-manipulation"
                style={{ color: "var(--primary)" }}
              >
                View all
              </Link>
            </div>

            <div className="space-y-4">
              {upcomingClasses.length > 0 ? (
                upcomingClasses.map((item: any, idx: number) => {
                  const dateLabel = formatRelativeDate(item.event_date || item.date) || "Today";
                  const timeLabel = formatTime12h(item.start_time || "9:00 AM") || "9:00 AM";
                  const joinState = getClassJoinState(item.event_date || item.date, item.start_time || "9:00 AM");
                  let monthStr = "CLASS";
                  let dayStr = "";
                  try {
                    const dt = new Date(item.event_date || item.date);
                    monthStr = dt.toLocaleDateString("en-US", { month: "short" }).toUpperCase();
                    dayStr = String(dt.getDate());
                  } catch { }

                  return (
                    <div
                      key={item.id || idx}
                      className={`flex items-center justify-between gap-3 ${idx > 0 ? "border-t pt-4" : ""}`}
                      style={idx > 0 ? { borderColor: "var(--border)" } : undefined}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {/* Date badge */}
                        <div
                          className="w-10 h-10 rounded-xl border flex flex-col items-center justify-center text-center shrink-0"
                          style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)" }}
                        >
                          <span className="text-[10px] font-bold uppercase leading-none" style={{ color: "var(--text-muted)" }}>{monthStr}</span>
                          <span className="text-sm font-bold leading-none mt-0.5" style={{ color: "var(--text)" }}>{dayStr}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-bold line-clamp-2 leading-snug" style={{ color: "var(--text)" }}>
                            {formatTitleCase(item.title)}
                          </h4>
                          <p className="text-xs flex items-center gap-1 mt-0.5" style={{ color: "var(--text-muted)" }}>
                            <Clock size={12} style={{ color: "var(--primary)" }} className="shrink-0" />
                            <span>{dateLabel} • {timeLabel}</span>
                          </p>
                          <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                            {formatTitleCase(item.module || item.courses?.title || mainCourse?.title || "Enrolled Course")}
                          </p>
                        </div>
                      </div>

                      {joinState.canJoin ? (
                        <Link
                          href="/curriculum"
                          className="btn-app-primary px-3 py-2 text-xs flex items-center justify-center shrink-0"
                        >
                          Join class
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="btn-app-secondary px-3 py-2 text-xs flex items-center justify-center shrink-0"
                        >
                          {joinState.label}
                        </button>
                      )}
                    </div>
                  );
                })
              ) : (
                <div
                  className="p-5 text-center space-y-2 rounded-[14px] border border-dashed"
                  style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)" }}
                >
                  <div className="flex items-center justify-center gap-1.5 text-sm font-bold" style={{ color: "var(--text)" }}>
                    <Clock size={16} style={{ color: "var(--primary)" }} className="shrink-0" />
                    <span>No live class scheduled right now</span>
                  </div>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {student?.batchTiming ? (
                      <span>Regular batch: <strong style={{ color: "var(--text)" }}>{formatTime12h(student.batchTiming)}</strong></span>
                    ) : (
                      <span>Check calendar for upcoming batch lectures.</span>
                    )}
                  </p>
                  <Link
                    href="/calendar"
                    className="btn-app-secondary inline-flex items-center gap-1.5 text-xs mt-1"
                  >
                    <span>Open timetable</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* Card D: Upcoming Tests */}
          <div className="dashboard-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm" style={{ color: "var(--text)" }}>
                <Clock size={17} style={{ color: "var(--primary)" }} />
                <span>Upcoming Tests</span>
              </div>
              <Link
                href="/tests"
                className="min-h-[44px] inline-flex items-center px-2 -mr-2 text-xs font-semibold hover:underline touch-manipulation"
                style={{ color: "var(--primary)" }}
              >
                View all
              </Link>
            </div>

            <div className="space-y-3">
              {upcomingTests.length > 0 ? (
                upcomingTests.map((t: any, idx: number) => (
                  <Link
                    key={t.id || idx}
                    href="/tests"
                    className={`min-h-[44px] flex items-center justify-between gap-2.5 p-2 rounded-xl transition-colors hover:bg-[var(--surface-2)] group touch-manipulation ${idx > 0 ? "border-t pt-3" : ""}`}
                    style={idx > 0 ? { borderColor: "var(--border)" } : undefined}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: "color-mix(in srgb, var(--warning) 14%, transparent)",
                          color: "var(--warning)",
                        }}
                      >
                        <CheckSquare size={16} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold line-clamp-2 leading-snug" style={{ color: "var(--text)" }}>
                          {formatTitleCase(t.title)}
                        </h4>
                        <p className="text-xs truncate mt-0.5" style={{ color: "var(--text-muted)" }}>
                          {formatRelativeDate(t.event_date || t.date, { fallback: "Scheduled" })} • {formatTitleCase(t.module || "Assessment")}
                        </p>
                      </div>
                    </div>
                    <ChevronRight size={16} style={{ color: "var(--text-muted)" }} className="shrink-0" />
                  </Link>
                ))
              ) : (
                <div
                  className="p-5 text-center space-y-2 rounded-[14px] border border-dashed"
                  style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)" }}
                >
                  <div className="flex items-center justify-center gap-1.5 text-sm font-bold" style={{ color: "var(--text)" }}>
                    <CheckCircle2 size={16} style={{ color: "var(--success)" }} className="shrink-0" />
                    <span>All assessments up to date</span>
                  </div>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>New mock tests and quizzes will appear here.</p>
                  <Link
                    href="/tests"
                    className="btn-app-secondary inline-flex items-center gap-1.5 text-xs mt-1"
                  >
                    <span>View tests</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Column 3 (4 of 12 cols): Learning Progress + Certificates + Quick Links */}
        <div className="lg:col-span-4 space-y-6">
          {/* Card E: Learning Progress */}
          <div className="dashboard-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm" style={{ color: "var(--text)" }}>
                <BarChart3 size={17} style={{ color: "var(--primary)" }} />
                <span>Learning Progress</span>
              </div>
              <Link
                href="/curriculum"
                className="min-h-[44px] inline-flex items-center px-2 -mr-2 text-xs font-semibold hover:underline touch-manipulation"
                style={{ color: "var(--primary)" }}
              >
                View all
              </Link>
            </div>

            {/* Circular Donut Gauge & Legend */}
            <div className="flex items-center gap-4 py-1">
              <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
                <svg className="w-20 h-20 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                  <path
                    style={{ color: "var(--surface-2)" }}
                    strokeWidth="3.5"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  {overallProgressPct > 0 && (
                    <path
                      style={{ color: "var(--primary)" }}
                      className="transition-all duration-200"
                      stroke="currentColor"
                      strokeDasharray={`${overallProgressPct}, 100`}
                      strokeDashoffset="0"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      fill="none"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                  )}
                </svg>
                <div className="absolute text-center flex flex-col items-center justify-center">
                  <span className="text-base font-bold leading-none tabular-nums" style={{ color: "var(--text)" }}>{overallProgressPct}%</span>
                  <span className="text-[11px] font-medium leading-tight mt-0.5" style={{ color: "var(--text-muted)" }}>Overall</span>
                </div>
              </div>

              {/* Legend List */}
              <div className="space-y-1.5 flex-1 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: "var(--primary)" }} />
                    <span className="font-medium">Lessons completed</span>
                  </div>
                  <span className="font-bold tabular-nums" style={{ color: "var(--text)" }}>{completedLessons}</span>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: "var(--warning)" }} />
                    <span className="font-medium">Remaining</span>
                  </div>
                  <span className="font-bold tabular-nums" style={{ color: "var(--text)" }}>{remainingLessonsCount}</span>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: "var(--text-muted)" }} />
                    <span className="font-medium">Total lessons</span>
                  </div>
                  <span className="font-bold tabular-nums" style={{ color: "var(--text)" }}>{totalLessons}</span>
                </div>
              </div>
            </div>

            {/* Per-Course Progress */}
            <div className="space-y-3 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
              <h5 className="text-xs font-bold" style={{ color: "var(--text)" }}>Enrolled Courses (This course)</h5>
              {enrolledCourses && enrolledCourses.length > 0 ? (
                enrolledCourses.map((c: any, idx: number) => {
                  // Single progress formula used everywhere: Math.round((completedLessons / totalLessons) * 100)
                  const coursePct = c.totalLessons
                    ? Math.round(((c.completedLessons || 0) / c.totalLessons) * 100)
                    : Math.round(c.progress || 0);

                  return (
                    <div key={c.id || idx} className="space-y-1.5">
                      <p className="font-semibold text-xs line-clamp-2" style={{ color: "var(--text)" }}>{formatTitleCase(c.title)}</p>
                      <ProgressBar
                        value={coursePct}
                        label={c.totalLessons ? `This course: ${c.completedLessons || 0}/${c.totalLessons} lessons` : "This course"}
                        rightLabel={`${coursePct}%`}
                      />
                    </div>
                  );
                })
              ) : (
                <p className="text-xs py-2 text-center" style={{ color: "var(--text-muted)" }}>No enrolled courses logged yet</p>
              )}
            </div>
          </div>

          {/* Card F: Certificates */}
          <div className="dashboard-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm" style={{ color: "var(--text)" }}>
                <Trophy size={17} style={{ color: "var(--warning)" }} />
                <span>Certificates</span>
              </div>
              <Link
                href="/certificates"
                className="min-h-[44px] inline-flex items-center px-2 -mr-2 text-xs font-semibold hover:underline touch-manipulation"
                style={{ color: "var(--primary)" }}
              >
                View all
              </Link>
            </div>

            {certificatesEarned > 0 ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "color-mix(in srgb, var(--warning) 14%, transparent)",
                      color: "var(--warning)",
                    }}
                  >
                    <Award size={20} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold" style={{ color: "var(--text)" }}>
                      {pluralize(certificatesEarned, "Certificate")} earned
                    </p>
                    <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                      Ready to view or download as PDF
                    </p>
                  </div>
                </div>
                <Link href="/certificates" className="btn-app-secondary px-3 text-xs shrink-0">
                  Open awards
                </Link>
              </div>
            ) : (
              <div
                className="p-5 text-center space-y-2 rounded-[14px] border border-dashed"
                style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)" }}
              >
                <div className="flex items-center justify-center gap-1.5 text-sm font-bold" style={{ color: "var(--text)" }}>
                  <Award size={16} style={{ color: "var(--warning)" }} className="shrink-0" />
                  <span>No certificates earned yet</span>
                </div>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Complete a course to unlock your first verified certificate.
                </p>
                <Link
                  href="/courses"
                  className="btn-app-secondary inline-flex items-center gap-1.5 text-xs mt-1"
                >
                  <span>Explore courses</span>
                  <ArrowRight size={13} />
                </Link>
              </div>
            )}
          </div>

          {/* Card G: Quick Links */}
          <div className="dashboard-card p-6 space-y-4">
            <div className="flex items-center gap-2 font-bold text-sm" style={{ color: "var(--text)" }}>
              <LayoutGrid size={17} style={{ color: "var(--primary)" }} />
              <span>Quick Links</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <Link
                href="/curriculum"
                className="flex flex-col items-center justify-center p-3 min-h-[76px] rounded-xl border text-center transition-colors duration-150 touch-manipulation hover:border-[var(--primary)]"
                style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)" }}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center mb-1.5"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--primary) 14%, transparent)",
                    color: "var(--primary)",
                  }}
                >
                  <PlayCircle size={18} />
                </div>
                <span className="text-xs font-semibold" style={{ color: "var(--text)" }}>
                  Classes
                </span>
              </Link>

              <Link
                href="/assignments"
                className="flex flex-col items-center justify-center p-3 min-h-[76px] rounded-xl border text-center transition-colors duration-150 touch-manipulation hover:border-[var(--primary)]"
                style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)" }}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center mb-1.5"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--success) 14%, transparent)",
                    color: "var(--success)",
                  }}
                >
                  <FileText size={18} />
                </div>
                <span className="text-xs font-semibold" style={{ color: "var(--text)" }}>
                  Tasks
                </span>
              </Link>

              <Link
                href="/tests"
                className="flex flex-col items-center justify-center p-3 min-h-[76px] rounded-xl border text-center transition-colors duration-150 touch-manipulation hover:border-[var(--primary)]"
                style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)" }}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center mb-1.5"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--accent-indigo) 14%, transparent)",
                    color: "var(--accent-indigo)",
                  }}
                >
                  <CheckSquare size={18} />
                </div>
                <span className="text-xs font-semibold" style={{ color: "var(--text)" }}>
                  Tests
                </span>
              </Link>

              <Link
                href="/curriculum?tab=resources"
                className="flex flex-col items-center justify-center p-3 min-h-[76px] rounded-xl border text-center transition-colors duration-150 touch-manipulation hover:border-[var(--primary)]"
                style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)" }}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center mb-1.5"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--warning) 14%, transparent)",
                    color: "var(--warning)",
                  }}
                >
                  <BookOpen size={18} />
                </div>
                <span className="text-xs font-semibold" style={{ color: "var(--text)" }}>
                  Notes
                </span>
              </Link>

              <Link
                href="/fees"
                className="flex flex-col items-center justify-center p-3 min-h-[76px] rounded-xl border text-center transition-colors duration-150 touch-manipulation hover:border-[var(--primary)]"
                style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)" }}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center mb-1.5"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--danger) 14%, transparent)",
                    color: "var(--danger)",
                  }}
                >
                  <Box size={18} />
                </div>
                <span className="text-xs font-semibold" style={{ color: "var(--text)" }}>
                  My Fees
                </span>
              </Link>

              <Link
                href="/certificates"
                className="flex flex-col items-center justify-center p-3 min-h-[76px] rounded-xl border text-center transition-colors duration-150 touch-manipulation hover:border-[var(--primary)]"
                style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)" }}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center mb-1.5"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--primary) 14%, transparent)",
                    color: "var(--primary)",
                  }}
                >
                  <Trophy size={18} />
                </div>
                <span className="text-xs font-semibold" style={{ color: "var(--text)" }}>
                  Awards
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
