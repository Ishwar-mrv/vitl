"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  WifiOff,
  Wifi,
  RotateCcw,
  BookOpen,
  CheckCircle2,
  Calendar,
  FileText,
  User,
  ArrowRight,
  Sparkles,
  X,
  Clock,
  ZoomIn,
  ZoomOut,
  ChevronRight,
  Layers,
  GraduationCap
} from "lucide-react";
import Link from "next/link";
import { getOfflineData, OFFLINE_KEYS } from "@/lib/offline-store";
import { renderHighlightedHtml, enhanceCodeBlocks } from "@/lib/codeHighlighter";
import { ProgressBar } from "@/components/ui/MobilePrimitives";
import { formatTitleCase, formatRelativeDate, pluralize, getAttendanceStatus } from "@/lib/ui-helpers";

export default function OfflinePage() {
  const [activeTab, setActiveTab] = useState<"dashboard" | "curriculum" | "attendance" | "tests">("dashboard");
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [isOnline, setIsOnline] = useState(false);
  const [activeOfflineLesson, setActiveOfflineLesson] = useState<any>(null);
  const [zoomLevel, setZoomLevel] = useState(16);

  // Read saved offline data
  const [offlineData, setOfflineData] = useState<{
    profile: any;
    dashboard: any;
    attendance: any;
    tests: any;
    curriculum: any;
  }>({
    profile: null,
    dashboard: null,
    attendance: null,
    tests: null,
    curriculum: null,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Profile
    const profile = getOfflineData<any>(OFFLINE_KEYS.PROFILE);

    // 2. Dashboard
    const dashboard = getOfflineData<any>(OFFLINE_KEYS.DASHBOARD);

    // 3. Attendance
    const attendance = getOfflineData<any>(OFFLINE_KEYS.ATTENDANCE);

    // 4. Tests
    const tests = getOfflineData<any>(OFFLINE_KEYS.TESTS);

    // 5. Curriculum (Check direct courseId or search keys)
    let curriculum = null;
    const courseId =
      dashboard?.mainCourse?.id ||
      dashboard?.enrolledCourses?.[0]?.course_id ||
      dashboard?.enrolledCourses?.[0]?.id;

    if (courseId) {
      curriculum = getOfflineData<any>(OFFLINE_KEYS.CURRICULUM_PREFIX + courseId);
    }

    if (!curriculum) {
      try {
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i);
          if (key && key.startsWith(OFFLINE_KEYS.CURRICULUM_PREFIX)) {
            curriculum = getOfflineData<any>(key);
            if (curriculum) break;
          }
        }
      } catch {}
    }

    setOfflineData({
      profile,
      dashboard,
      attendance,
      tests,
      curriculum,
    });

    // Check online status
    setIsOnline(navigator.onLine);

    const handleOnline = () => {
      setIsOnline(true);
      setTimeout(() => {
        window.location.href = "/dashboard";
      }, 1500);
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleRetry = () => {
    setIsReconnecting(true);
    if (navigator.onLine) {
      window.location.href = "/dashboard";
    } else {
      setTimeout(() => {
        setIsReconnecting(false);
      }, 1200);
    }
  };

  const student = offlineData.dashboard?.student || offlineData.profile;
  const attendanceStats = offlineData.dashboard?.attendanceStats || {
    percentage: offlineData.attendance?.stats?.percentage || 0,
    total: offlineData.attendance?.stats?.total || 0,
    present: offlineData.attendance?.stats?.present || 0,
  };
  const mainCourse = offlineData.dashboard?.mainCourse || offlineData.curriculum?.courseInfo;
  const modules = offlineData.curriculum?.modules || [];
  const attendanceRecords = offlineData.attendance?.records || [];
  const savedTests = offlineData.tests?.tests || [];

  const hasAnyOfflineData = Boolean(student || mainCourse || modules.length > 0 || attendanceRecords.length > 0);

  // Lesson note highlighted HTML
  const lessonHtml = useMemo(() => {
    if (!activeOfflineLesson?.notes_content) return "";
    return renderHighlightedHtml(activeOfflineLesson.notes_content);
  }, [activeOfflineLesson?.notes_content]);

  useEffect(() => {
    if (activeOfflineLesson) {
      const t = setTimeout(() => enhanceCodeBlocks(), 100);
      return () => clearTimeout(t);
    }
  }, [activeOfflineLesson]);

  const attStatus = getAttendanceStatus(attendanceStats.percentage || 0);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col font-sans pb-[env(safe-area-inset-bottom)]">
      {/* Top Offline Mode Header */}
      <header
        className="safe-top-bar sticky top-0 z-40 backdrop-blur-md border-b border-[var(--border)] px-4 py-2.5 sm:px-6"
        style={{ backgroundColor: "color-mix(in srgb, var(--surface) 92%, transparent)" }}
      >
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isOnline ? "bg-emerald-50 text-emerald-600 border border-emerald-200" : "bg-amber-50 text-amber-600 border border-amber-200"}`}>
              {isOnline ? <Wifi size={17} /> : <WifiOff size={17} />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-slate-900 tracking-tight truncate">
                  Vision Learn
                </h1>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${isOnline ? "bg-emerald-50 text-emerald-700 border-emerald-300" : "bg-amber-50 text-amber-800 border-amber-300"}`}>
                  {isOnline ? "Online" : "Offline"}
                </span>
              </div>
              <p className="text-xs text-slate-600 font-medium truncate">
                {student?.name ? `${student.name} (${student.student_id || student.batch || "Student"})` : "Viewing saved learning data"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isOnline ? (
              <Link
                href="/dashboard"
                className="btn-app-primary px-4 text-xs bg-emerald-600 hover:bg-emerald-700"
              >
                Go online <ArrowRight size={14} />
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleRetry}
                disabled={isReconnecting}
                className="btn-app-secondary px-3.5 text-xs"
              >
                <RotateCcw size={14} className={isReconnecting ? "animate-spin" : ""} />
                {isReconnecting ? "Checking..." : "Reconnect"}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 space-y-5">
        {!hasAnyOfflineData ? (
          <div className="bg-white rounded-3xl p-8 sm:p-12 text-center border border-slate-200/80 shadow-sm max-w-md mx-auto my-8 space-y-4">
            <div className="w-16 h-16 rounded-3xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto">
              <WifiOff size={30} />
            </div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              No offline data found
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Connect to the internet once and sign in to download your courses, notes, and attendance for offline study.
            </p>
            <button
              type="button"
              onClick={handleRetry}
              className="btn-app-primary w-full text-sm"
            >
              <RotateCcw size={16} /> Check connection
            </button>
          </div>
        ) : (
          <>
            {/* Student Info Card */}
            <div className="welcome-banner text-white rounded-[14px] p-4 sm:p-6 relative overflow-hidden flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="relative z-10 space-y-1 min-w-0">
                <span className="text-xs font-semibold text-[#60A5FA] bg-blue-500/15 border border-blue-500/30 px-2.5 py-0.5 rounded-md inline-block">
                  Offline Learning Hub
                </span>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight line-clamp-2">
                  {student?.name || "Student"}
                </h2>
                <p className="text-xs text-[var(--text-muted)] font-medium truncate">
                  {formatTitleCase(mainCourse?.title) || "Enrolled Course"} • Batch: {student?.batch || "Active"}
                </p>
              </div>

              <div className="flex items-center gap-3 relative z-10 w-full sm:w-auto">
                <div className="bg-[var(--surface-2)] rounded-xl px-4 py-2.5 border border-[var(--border)] flex-1 sm:flex-initial text-center sm:text-right">
                  <span className="text-xs font-semibold text-[var(--text-muted)] block">Attendance</span>
                  <span className="text-xl font-bold text-white">{attendanceStats.percentage}%</span>
                </div>
                <div className="bg-[var(--surface-2)] rounded-xl px-4 py-2.5 border border-[var(--border)] flex-1 sm:flex-initial text-center sm:text-right">
                  <span className="text-xs font-semibold text-[var(--text-muted)] block">Modules</span>
                  <span className="text-xl font-bold text-white">{modules.length || 1}</span>
                </div>
              </div>
            </div>

            {/* Offline Navigation Tabs */}
            <div className="flex items-center gap-1.5 p-1.5 bg-[var(--surface-2)] border border-[var(--border)] rounded-2xl overflow-x-auto scrollbar-none">
              <button
                type="button"
                onClick={() => setActiveTab("dashboard")}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  activeTab === "dashboard"
                    ? "bg-[var(--primary)] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                <Sparkles size={14} /> Overview
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("curriculum")}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  activeTab === "curriculum"
                    ? "bg-[var(--primary)] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                <BookOpen size={14} /> Lessons ({modules.reduce((acc: number, m: any) => acc + (m.lessons?.length || 0), 0)})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("attendance")}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  activeTab === "attendance"
                    ? "bg-[var(--primary)] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                <CheckCircle2 size={14} /> Attendance ({attendanceRecords.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("tests")}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  activeTab === "tests"
                    ? "bg-[var(--primary)] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                <FileText size={14} /> Tests ({savedTests.length})
              </button>
            </div>

            {/* 1. Dashboard Overview */}
            {activeTab === "dashboard" && (
              <div className="space-y-4 animate-in fade-in duration-150">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
                    <span className="text-xs font-bold text-slate-600">Classes held</span>
                    <p className="text-2xl font-bold text-slate-900">{attendanceStats.total || attendanceRecords.length || 0}</p>
                    <p className={`text-xs font-semibold ${attStatus.textClass}`}>{attendanceStats.present || 0} attended</p>
                  </div>
                  <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-2">
                    <span className="text-xs font-bold text-slate-600">Course progress</span>
                    <ProgressBar
                      value={offlineData.dashboard?.stats?.courseProgress || 0}
                      label={`${offlineData.dashboard?.stats?.courseProgress || 0}% completed`}
                      barClassName="bg-indigo-600"
                    />
                  </div>
                  <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
                    <span className="text-xs font-bold text-slate-600">Offline cache</span>
                    <p className="text-xl font-bold text-emerald-700 flex items-center gap-1.5">
                      <CheckCircle2 size={18} /> Ready
                    </p>
                    <p className="text-xs font-medium text-slate-600">Notes & history saved</p>
                  </div>
                </div>

                {/* Quick Action: Start Learning */}
                <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-indigo-950">Read course lessons offline</h3>
                    <p className="text-xs text-indigo-800 font-medium mt-0.5">All cached theory and practical notes work without internet.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("curriculum")}
                    className="btn-app-primary px-4 text-xs shrink-0"
                  >
                    Open saved lessons
                  </button>
                </div>
              </div>
            )}

            {/* 2. Lessons & Notes Tab */}
            {activeTab === "curriculum" && (
              <div className="space-y-4 animate-in fade-in duration-150">
                {modules.length === 0 ? (
                  <div className="bg-white rounded-2xl p-8 text-center border border-slate-200/80 space-y-2">
                    <BookOpen size={28} className="mx-auto text-slate-400" />
                    <p className="text-sm font-bold text-slate-700">No course modules cached yet.</p>
                    <p className="text-xs text-slate-600">Visit My Courses while connected to save lesson notes.</p>
                  </div>
                ) : (
                  modules.map((mod: any, modIdx: number) => (
                    <div key={mod.id || modIdx} className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
                      <div className="bg-slate-50/80 px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                        <h4 className="text-sm font-bold text-slate-900 line-clamp-2">
                          <span className="text-indigo-600 mr-1.5">Module {modIdx + 1}:</span>
                          {formatTitleCase(mod.title)}
                        </h4>
                        <span className="text-xs font-bold text-slate-600 bg-white px-2.5 py-0.5 rounded-md border border-slate-200/80 shrink-0">
                          {mod.lessons?.length || 0} {pluralize(mod.lessons?.length || 0, "lesson")}
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {(mod.lessons || []).map((les: any, lesIdx: number) => (
                          <button
                            type="button"
                            key={les.id || lesIdx}
                            onClick={() => setActiveOfflineLesson(les)}
                            className="w-full text-left min-h-[56px] p-3.5 sm:p-4 hover:bg-indigo-50/40 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-100">
                                <BookOpen size={15} />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-800 group-hover:text-indigo-600 transition-colors line-clamp-2">
                                  {formatTitleCase(les.title)}
                                </p>
                                <p className="text-xs text-slate-600 font-medium mt-0.5 flex items-center gap-1.5">
                                  <span>{formatTitleCase(les.lesson_type || les.type || "Theory")}</span>
                                  {les.duration && <span>• {les.duration} min</span>}
                                </p>
                              </div>
                            </div>
                            <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 group-hover:bg-indigo-600 group-hover:text-white text-xs font-bold transition-colors shrink-0">
                              Read notes
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 3. Attendance Tab */}
            {activeTab === "attendance" && (
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden animate-in fade-in duration-150">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Cached attendance history</h3>
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${attStatus.badgeClass}`}>
                    {attendanceStats.percentage}% attendance ({attStatus.label})
                  </span>
                </div>
                {attendanceRecords.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-600">No attendance records found in offline cache.</p>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-[480px] overflow-y-auto">
                    {attendanceRecords.map((rec: any, idx: number) => {
                      const isPresent = (rec.status || "").toLowerCase() === "present";
                      const isLeave = (rec.status || "").toLowerCase() === "leave";
                      return (
                        <div key={rec.id || idx} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900">
                              {rec.date ? formatRelativeDate(rec.date, { includeYear: true }) : `Class #${idx + 1}`}
                            </p>
                            <p className="text-xs text-slate-600 font-medium mt-0.5 truncate">{formatTitleCase(rec.courses?.title || offlineData.attendance?.courseTitle || "Course session")}</p>
                          </div>
                          <span className={`px-2.5 py-1 rounded-md text-xs font-bold shrink-0 ${
                            isPresent
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : isLeave
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-rose-50 text-rose-700 border border-rose-200"
                          }`}>
                            {formatTitleCase(rec.status || "Present")}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 4. Tests Tab */}
            {activeTab === "tests" && (
              <div className="space-y-3 animate-in fade-in duration-150">
                {savedTests.length === 0 ? (
                  <div className="bg-white rounded-2xl p-8 text-center border border-slate-200/80 space-y-2">
                    <FileText size={28} className="mx-auto text-slate-400" />
                    <p className="text-sm font-bold text-slate-700">No tests cached yet.</p>
                    <p className="text-xs text-slate-600">Open Tests while online to enable offline review.</p>
                  </div>
                ) : (
                  savedTests.map((t: any, idx: number) => (
                    <div key={t.id || idx} className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 line-clamp-2">{formatTitleCase(t.title)}</h4>
                        <p className="text-xs text-slate-600 font-medium mt-0.5">
                          {t.duration_minutes || t.duration || 10} min • {t.questions?.length || 10} {pluralize(t.questions?.length || 10, "question")}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-bold shrink-0">
                        Offline ready
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* OFFLINE LESSON VIEWER MODAL */}
      {activeOfflineLesson && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
          <div className="bg-white w-full max-w-4xl h-full sm:h-[90vh] sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
            {/* Header */}
            <div className="safe-top-bar px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-white shrink-0">
              <div className="min-w-0 pr-2">
                <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 inline-block">
                  Offline Notes
                </span>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 line-clamp-2 mt-1">
                  {formatTitleCase(activeOfflineLesson.title)}
                </h3>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoomLevel((z) => Math.max(12, z - 2))}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                  title="Zoom out"
                  aria-label="Zoom out"
                >
                  <ZoomOut size={16} />
                </button>
                <span className="text-xs font-bold text-slate-600 min-w-[36px] text-center">
                  {Math.round((zoomLevel / 16) * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomLevel((z) => Math.min(26, z + 2))}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                  title="Zoom in"
                  aria-label="Zoom in"
                >
                  <ZoomIn size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveOfflineLesson(null)}
                  aria-label="Close lesson notes"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-xl hover:bg-slate-100 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Reading Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-white">
              <article
                className="prose prose-slate max-w-none text-slate-700 leading-relaxed"
                style={{ fontSize: `${zoomLevel}px` }}
              >
                {lessonHtml ? (
                  <div
                    dangerouslySetInnerHTML={{ __html: lessonHtml }}
                    className="rich-content"
                  />
                ) : (
                  <div className="py-12 text-center text-slate-600 space-y-2">
                    <BookOpen size={32} className="mx-auto text-slate-400" />
                    <p className="text-sm font-bold text-slate-700">No written notes found for this lesson.</p>
                    <p className="text-xs">This lesson may be an interactive video or practical session.</p>
                  </div>
                )}
              </article>
            </div>

            {/* Footer */}
            <div className="px-4 py-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-600">
              <span className="text-xs flex items-center gap-1">
                <Clock size={13} /> {activeOfflineLesson.duration || 5} min reading
              </span>
              <button
                type="button"
                onClick={() => setActiveOfflineLesson(null)}
                className="btn-app-secondary px-4 text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
