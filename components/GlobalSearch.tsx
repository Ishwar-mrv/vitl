"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { Search, X, BookOpen, PlayCircle, FileText, PenTool, Bell, Command, Loader2, ArrowRight, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase-browser";
import { useRouter } from "next/navigation";

export function GlobalSearch() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any>({
    courses: [],
    lessons: [],
    materials: [],
    tests: [],
    notifications: []
  });
  const [isLoading, setIsLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isMac, setIsMac] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsMac(/(Mac|iPhone|iPod|iPad)/i.test(navigator.platform || navigator.userAgent));
    }
  }, []);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check for Ctrl+K or Cmd+K
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.code === 'KeyK')) {
        e.preventDefault();
        setIsOpen(true);
      }
      
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Reset selectedIndex whenever search query changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
      setSelectedIndex(0);
    }
  }, [isOpen]);

  // Perform search
  const performSearch = useCallback(async (searchQuery: string) => {
    if (searchQuery.length < 2) {
      setResults({ courses: [], lessons: [], materials: [], tests: [], notifications: [] });
      return;
    }

    setIsLoading(true);
    const q = `%${searchQuery}%`;

    try {
      // 1. Get current student profile to get their ID and enrollments
      const profileRes = await fetch("/api/auth/profile");
      if (!profileRes.ok) throw new Error("Not authenticated");
      const student = await profileRes.json();

      // 2. Get enrolled course IDs
      const { data: enrollments } = await supabase
        .from("enrollments")
        .select("course_id")
        .eq("student_id", student.id);
      
      const enrolledCourseIds = enrollments?.map((e: any) => e.course_id) || [];

      if (enrolledCourseIds.length === 0) {
        setResults({ courses: [], lessons: [], materials: [], tests: [], notifications: [] });
        return;
      }

      // 3. Perform filtered search
      const [courses, lessons, materials, tests, notifications, schedulesRes] = await Promise.all([
        supabase.from("courses").select("id, title, course_code").in("id", enrolledCourseIds).ilike("title", q).limit(3),
        supabase.from("lessons").select("id, title, type, lesson_type").in("course_id", enrolledCourseIds).ilike("title", q).limit(5),
        supabase.from("materials").select("id, title").in("course_id", enrolledCourseIds).eq("is_published", true).ilike("title", q).limit(5),
        supabase.from("tests").select("id, title").in("course_id", enrolledCourseIds).eq("is_published", true).ilike("title", q).limit(5),
        supabase.from("user_notifications").select(`
          id,
          notifications (title, message)
        `)
        .eq("user_id", student.id)
        .order("created_at", { ascending: false }),
        supabase.from("schedules").select("title, date, start_time").in("course_id", enrolledCourseIds)
      ]);

      // Further filter notifications in memory if ilike is hard on joined tables
      const filteredNotifications = (notifications.data || [])
        .filter((un: any) => 
          un.notifications?.title?.toLowerCase().includes(searchQuery.toLowerCase()) || 
          un.notifications?.message?.toLowerCase().includes(searchQuery.toLowerCase())
        )
        .slice(0, 3);

      const schedulesList = schedulesRes.data || [];
      const checkIsLessonLocked = (lessonTitle: string) => {
        const normalize = (str: string) => str.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
        const lTitle = normalize(lessonTitle);
        
        const schedule = schedulesList.find((st: any) => {
          const sTitle = normalize(st.title);
          return sTitle.includes(lTitle);
        });
        
        if (!schedule) return true; // No schedule = locked
        
        try {
          const now = new Date();
          const schedDate = new Date(schedule.date);
          const schedTime = schedule.start_time || "00:00";
          const [sh, sm] = schedTime.split(':');
          schedDate.setHours(parseInt(sh), parseInt(sm), 0);
          return now < schedDate;
        } catch (e) {
          return true;
        }
      };

      setResults({
        courses: courses.data || [],
        lessons: (lessons.data || []).map((l: any) => ({
          ...l,
          isLocked: checkIsLessonLocked(l.title)
        })),
        materials: materials.data || [],
        tests: tests.data || [],
        notifications: filteredNotifications.map((un: any) => ({
          id: un.id,
          title: un.notifications?.title,
          message: un.notifications?.message
        }))
      });
    } catch (err) {
      console.error("Search error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      performSearch(query);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, performSearch]);

  const flatResults = [
    ...results.courses.map((r: any) => ({ ...r, type: 'course', icon: BookOpen, href: `/curriculum?course=${r.id}`, category: 'Courses' })),
    ...results.lessons.map((r: any) => {
      const lType = (r.lesson_type || r.type || 'video').toLowerCase();
      let icon = PlayCircle;
      if (r.isLocked) icon = Lock;
      else if (lType === 'notes' || lType === 'article') icon = BookOpen;
      else if (lType === 'document') icon = FileText;
      else if (lType === 'assignment' || lType === 'project' || lType === 'mcq') icon = PenTool;
      
      return { 
        ...r, 
        type: 'lesson', 
        icon, 
        href: `/curriculum?lessonId=${r.id}`, 
        category: 'Lessons',
        isLocked: r.isLocked 
      };
    }),
    ...results.materials.map((r: any) => ({ ...r, type: 'material', icon: FileText, href: `/materials`, category: 'Materials' })),
    ...results.tests.map((r: any) => ({ ...r, type: 'test', icon: PenTool, href: `/tests`, category: 'Tests' })),
    ...results.notifications.map((r: any) => ({ ...r, type: 'notification', icon: Bell, href: `/notifications`, category: 'Notifications' }))
  ];

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (flatResults.length > 0) {
        setSelectedIndex(prev => (prev + 1) % flatResults.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (flatResults.length > 0) {
        setSelectedIndex(prev => (prev - 1 + flatResults.length) % flatResults.length);
      }
    } else if (e.key === "Enter") {
      if (flatResults.length > 0 && flatResults[selectedIndex]) {
        router.push(flatResults[selectedIndex].href);
        setIsOpen(false);
      }
    }
  };

  if (!isOpen) return (
    <button 
      type="button"
      onClick={() => setIsOpen(true)}
      aria-label="Search courses, lessons"
      className="min-h-[44px] flex items-center gap-2 px-3.5 py-1.5 md:w-80 lg:w-96 rounded-xl border transition-colors duration-150 text-left group cursor-pointer touch-manipulation"
      style={{
        backgroundColor: "var(--surface-2)",
        borderColor: "var(--border)",
        color: "var(--text-muted)",
      }}
    >
      <Search size={16} className="shrink-0" style={{ color: "var(--text-muted)" }} />
      <span className="text-xs sm:text-sm font-medium truncate flex-1" style={{ color: "var(--text-muted)" }}>
        <span className="sm:hidden">Search courses, lessons...</span>
        <span className="hidden sm:inline">Search courses, lessons...</span>
      </span>
      <kbd
        className="hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          color: "var(--text-muted)",
        }}
      >
        {isMac ? (
          <>
            <Command size={11} aria-hidden="true" />
            <span>K</span>
          </>
        ) : (
          <span>Ctrl K</span>
        )}
      </kbd>
    </button>
  );

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center md:pt-[10vh] p-0 md:px-4">
      <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-150" onClick={() => setIsOpen(false)} />
      
      <div
        className="relative w-full h-full md:h-auto md:max-w-2xl md:rounded-[14px] overflow-hidden animate-in md:zoom-in-95 duration-150 flex flex-col max-h-screen md:max-h-[80vh] border"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          color: "var(--text)",
        }}
      >
        <div
          className="safe-top-bar flex items-center px-4 py-2 md:py-0 border-b sticky top-0 z-20"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
          }}
        >
          <Search size={20} className="shrink-0" style={{ color: "var(--text-muted)" }} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search courses, lessons..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            className="w-full px-3 py-3.5 md:py-4 outline-none text-sm font-medium bg-transparent"
            style={{ color: "var(--text)" }}
          />

          <div className="flex items-center gap-1">
            {isLoading ? (
              <Loader2 size={18} className="animate-spin" style={{ color: "var(--primary)" }} />
            ) : query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search query"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X size={18} />
              </button>
            ) : (
              <span
                className="hidden md:inline-block text-xs font-semibold border px-1.5 py-0.5 rounded uppercase tracking-wider"
                style={{
                  borderColor: "var(--border)",
                  color: "var(--text-muted)",
                }}
              >
                ESC
              </span>
            )}
            
            {/* Mobile-only Close Button */}
            <button 
              type="button"
              onClick={() => setIsOpen(false)}
              className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl cursor-pointer"
              style={{ color: "var(--text-muted)" }}
              aria-label="Close search"
            >
              <X size={22} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-2" ref={scrollContainerRef}>
          {query.length < 2 ? (
            <div className="p-8 text-center">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-4"
                style={{ backgroundColor: "var(--surface-2)", color: "var(--text-muted)" }}
              >
                <Search size={24} />
              </div>
              <h3 className="text-sm font-bold" style={{ color: "var(--text)" }}>Search Vision Learn</h3>
              <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>Find courses, lessons, tests, and study notes.</p>
            </div>
          ) : flatResults.length === 0 && !isLoading ? (
            <div className="p-8 text-center" style={{ color: "var(--text-muted)" }}>
              <p className="text-xs font-medium">No results found for "{query}"</p>
            </div>
          ) : (
            <div className="space-y-4 py-2">
              {['Courses', 'Lessons', 'Materials', 'Tests', 'Notifications'].map(category => {
                const categoryResults = flatResults.filter(r => r.category === category);
                if (categoryResults.length === 0) return null;

                return (
                  <div key={category} className="space-y-1">
                    <h4 className="px-3 text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "var(--text-muted)" }}>{category}</h4>
                    {categoryResults.map((result) => {
                      const overallIndex = flatResults.indexOf(result);
                      const isSelected = selectedIndex === overallIndex;

                      return (
                        <button
                          type="button"
                          key={`${result.type}-${result.id}`}
                          onClick={() => {
                            router.push(result.href);
                            setIsOpen(false);
                          }}
                          onMouseEnter={() => setSelectedIndex(overallIndex)}
                          className="w-full min-h-[48px] flex items-center gap-3 p-3 rounded-xl transition-colors text-left group cursor-pointer"
                          style={
                            isSelected
                              ? { backgroundColor: "var(--primary)", color: "#FFFFFF" }
                              : { color: "var(--text)" }
                          }
                        >
                          <div
                            className="p-2 rounded-lg shrink-0"
                            style={
                              isSelected
                                ? { backgroundColor: "rgba(255,255,255,0.2)", color: "#FFFFFF" }
                                : { backgroundColor: "var(--surface-2)", color: "var(--primary)" }
                            }
                          >
                            <result.icon size={16} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-bold truncate" style={{ color: isSelected ? "#FFFFFF" : "var(--text)" }}>
                                {result.title}
                              </p>
                              {result.isLocked && (
                                <span
                                  className="text-xs font-bold px-1.5 py-0.5 rounded border shrink-0"
                                  style={
                                    isSelected
                                      ? { backgroundColor: "rgba(255,255,255,0.2)", color: "#FFFFFF", borderColor: "rgba(255,255,255,0.25)" }
                                      : { backgroundColor: "color-mix(in srgb, var(--danger) 14%, transparent)", color: "var(--danger)", borderColor: "color-mix(in srgb, var(--danger) 30%, transparent)" }
                                  }
                                >
                                  Locked
                                </span>
                              )}
                            </div>
                            {result.course_code && (
                              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: isSelected ? "rgba(255,255,255,0.85)" : "var(--text-muted)" }}>
                                {result.course_code}
                              </p>
                            )}
                            {result.message && (
                              <p className="text-xs truncate" style={{ color: isSelected ? "rgba(255,255,255,0.85)" : "var(--text-muted)" }}>
                                {result.message}
                              </p>
                            )}
                          </div>
                          <ArrowRight size={14} className="shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div
          className="hidden sm:flex px-4 py-3 border-t items-center justify-between text-xs font-semibold"
          style={{
            backgroundColor: "var(--surface-2)",
            borderColor: "var(--border)",
            color: "var(--text-muted)",
          }}
        >
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 rounded border" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>↵</kbd> Select</span>
            <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 rounded border" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>↑↓</kbd> Navigate</span>
          </div>
          <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 rounded border" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>ESC</kbd> Close</span>
        </div>
      </div>
    </div>
  );
}
