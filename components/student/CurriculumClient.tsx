"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronDown,
  PlayCircle,
  FileText,
  PenTool,
  Loader2,
  Check,
  Lock,
  Play,
  Zap,
  Award,
  Clock,
  Calendar,
  Layers,
  Search,
  CheckCircle2,
  Sparkles,
  HelpCircle,
  FolderCode,
  Video,
  ListOrdered,
  LayoutList,
  ArrowUpDown,
  Home,
  ChevronRight,
  Monitor,
  Circle,
  Download,
  Users,
  Bell,
  User,
  Briefcase,
  Star,
  Code2,
  CheckCircle,
  FileCode,
  ExternalLink,
  MoreVertical,
  TrendingUp,
  Smartphone,
  Cpu,
  Eye,
  Link2,
  FileSpreadsheet,
  Presentation,
  MessageCircle,
  Phone,
  X,
  ArrowLeft,
  Wifi,
  WifiOff,
  RotateCcw
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { calculateReadingStats } from "@/lib/readingTime";
import dynamic from "next/dynamic";
import { CacheManager } from "@/lib/cache-manager";
import { useCachedCurriculum } from "@/hooks/use-cached-curriculum";
import { useSyncStatus } from "@/hooks/use-sync-status";
import { DownloadButton } from "@/components/DownloadButton";
import { useSearchParams, useRouter } from "next/navigation";
import {
  getOfflineData,
  saveOfflineData,
  OFFLINE_KEYS,
  saveDexieCache,
  getDexieCache,
  saveCachedLesson,
  getCachedLesson,
} from "@/lib/offline-store";
import { pluralize, formatTitleCase } from "@/lib/ui-helpers";
import { ProgressBar } from "@/components/ui/MobilePrimitives";

function OpeningLessonFallback() {
  const [pct, setPct] = useState(18);
  useEffect(() => {
    const t = window.setInterval(() => {
      setPct((p) => (p >= 92 ? 92 : p + (p < 55 ? 14 : 5)));
    }, 180);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <div className="bg-white p-7 rounded-3xl shadow-xl flex flex-col items-center gap-3.5 w-64">
        <Loader2 className="animate-spin text-indigo-600" size={30} />
        <div className="w-full space-y-1.5 text-center">
          <div className="flex items-center justify-between text-xs font-black text-slate-900 uppercase tracking-wider">
            <span>Opening Lesson</span>
            <span className="text-indigo-600 tabular-nums">{pct}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-[11px] font-medium text-slate-500">Usually takes 1–2 sec</p>
        </div>
      </div>
    </div>
  );
}

const LessonViewer = dynamic(() => import("./LessonViewer"), {
  loading: () => <OpeningLessonFallback />,
});

const NoteViewer = dynamic(() => import("@/app/(dashboard)/materials/NoteViewer"), {
  loading: () => null
});

function getMaterialTypeConfig(type: string = "") {
  const t = type.toLowerCase().trim();
  switch (t) {
    case "excel":
    case "sheets":
    case "sheet":
      return {
        label: "EXCEL",
        Icon: FileSpreadsheet,
        badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
        iconCls: "bg-emerald-50 text-emerald-600 border-emerald-200/80",
      };
    case "word":
    case "doc":
    case "docx":
      return {
        label: "WORD",
        Icon: FileText,
        badgeCls: "bg-blue-50 text-blue-700 border-blue-200/70",
        iconCls: "bg-blue-50 text-blue-600 border-blue-200/70",
      };
    case "powerpoint":
    case "ppt":
    case "pptx":
      return {
        label: "PPT",
        Icon: Presentation,
        badgeCls: "bg-orange-50 text-orange-700 border-orange-200/80",
        iconCls: "bg-orange-50 text-orange-600 border-orange-200/80",
      };
    case "pdf":
      return {
        label: "PDF",
        Icon: FileText,
        badgeCls: "bg-rose-50 text-rose-700 border-rose-200/70",
        iconCls: "bg-rose-50 text-rose-600 border-rose-200/70",
      };
    case "video":
      return {
        label: "VIDEO",
        Icon: Video,
        badgeCls: "bg-indigo-50 text-indigo-700 border-indigo-200/70",
        iconCls: "bg-indigo-50 text-indigo-600 border-indigo-200/70",
      };
    case "windows":
      return {
        label: "WINDOWS",
        Icon: FileText,
        badgeCls: "bg-sky-50 text-sky-700 border-sky-200/70",
        iconCls: "bg-sky-50 text-sky-600 border-sky-200/70",
      };
    case "note":
    case "notes":
    case "code":
      return {
        label: "NOTES",
        Icon: BookOpen,
        badgeCls: "bg-amber-50 text-amber-800 border-amber-200/80",
        iconCls: "bg-amber-50 text-amber-600 border-amber-200/80",
      };
    default:
      return {
        label: t.toUpperCase() || "DOC",
        Icon: FileText,
        badgeCls: "bg-slate-100 text-slate-700 border-slate-200/70",
        iconCls: "bg-slate-100 text-slate-600 border-slate-200/70",
      };
  }
}

const normalize = (str: string) => (str || "").toLowerCase().replace(/[^a-z0-9]/g, "").trim();

const isScheduleTypeMatch = (s: any, l: any) => {
  const sType = (s.type || 'class').toLowerCase();
  const lType = (l.lesson_type || l.type || 'video').toLowerCase();
  if (lType === 'mcq') return sType === 'quiz';
  if (lType === 'assignment') return sType === 'assignment';
  if (lType === 'project') return sType === 'project';
  return sType === 'class' || sType === 'lecture' || sType === 'event';
};

const getLatestScheduleForLesson = (currentSchedules: any[], lesson: any) => {
  if (!lesson || !currentSchedules || currentSchedules.length === 0) return null;
  const matching = currentSchedules.filter((st: any) => {
    const sTitle = st.title || '';
    const parts = sTitle.split(':');
    const lessonPart = parts[parts.length - 1].trim();
    return normalize(lessonPart) === normalize(lesson.title) && isScheduleTypeMatch(st, lesson);
  });
  if (matching.length === 0) return null;
  if (matching.length === 1) return matching[0];
  return [...matching].sort((a: any, b: any) => {
    const timeA = new Date(`${a.date}T${a.start_time || '00:00'}`).getTime();
    const timeB = new Date(`${b.date}T${b.start_time || '00:00'}`).getTime();
    return timeB - timeA;
  })[0];
};

export function CurriculumClient({
  initialModules: propModules = [],
  initialProgress: propProgress = [],
  studentId,
  initialSchedules: propSchedules = [],
  initialAllSchedules: propAllSchedules = [],
  initialTests: propTests = [],
  initialMaterials: propMaterials = [],
  initialBatch = null,
  initialCourseId = null,
  availableBatches = [],
  initialChapters: propChapters = [],
  courseInfo: propCourseInfo = null,
  assignmentsCount: propAssignmentsCount = 0,
  completedAssignmentsCount: propCompletedAssignmentsCount = 0,
  lazyMode = false,
}: {
  initialModules: any[],
  initialProgress: string[],
  studentId: string,
  initialSchedules?: any[],
  initialAllSchedules?: any[],
  initialTests?: any[],
  initialMaterials?: any[],
  initialBatch?: string | null,
  initialCourseId?: string | null,
  availableBatches?: any[],
  initialChapters?: any[],
  courseInfo?: any,
  assignmentsCount?: number,
  completedAssignmentsCount?: number,
  lazyMode?: boolean,
}) {
  const courseId = initialCourseId || propModules[0]?.course_id || "default";
  const courseKey = OFFLINE_KEYS.CURRICULUM_PREFIX + courseId;
  const { isOnline, justReconnected, pendingCount } = useSyncStatus();

  // Safe offline hydration inside useEffect to prevent React 19 hydration mismatch
  const [cachedCurriculum, setCachedCurriculum] = useState<any>(null);

  useEffect(() => {
    if (!propModules || propModules.length === 0) {
      const cached = getOfflineData<any>(courseKey);
      if (cached) {
        setCachedCurriculum(cached);
      }
    }
  }, [courseKey, propModules]);

  const initialModules = (propModules && propModules.length > 0) ? propModules : (cachedCurriculum?.modules || []);
  const initialProgress = (propProgress && propProgress.length > 0) ? propProgress : (cachedCurriculum?.progress || []);
  const initialSchedules = (propSchedules && propSchedules.length > 0) ? propSchedules : (cachedCurriculum?.schedules || []);
  const initialAllSchedules = (propAllSchedules && propAllSchedules.length > 0) ? propAllSchedules : (cachedCurriculum?.allSchedules || []);
  const baseTests = (propTests && propTests.length > 0) ? propTests : (cachedCurriculum?.tests || []);
  const baseMaterials = (propMaterials && propMaterials.length > 0) ? propMaterials : (cachedCurriculum?.materials || []);
  const baseChapters = (propChapters && propChapters.length > 0) ? propChapters : (cachedCurriculum?.chapters || []);
  const courseInfo = propCourseInfo || cachedCurriculum?.courseInfo || null;

  // Granular on-demand state for Units -> Chapters -> Lessons -> Tabs
  const [chaptersByModule, setChaptersByModule] = useState<Record<string, any[]>>({});
  const [uncategorizedByModule, setUncategorizedByModule] = useState<Record<string, any[]>>({});
  const [loadedModules, setLoadedModules] = useState<Record<string, boolean>>({});
  const [loadingModules, setLoadingModules] = useState<Record<string, boolean>>({});
  const [moduleErrors, setModuleErrors] = useState<Record<string, string>>({});

  const [lessonsByChapter, setLessonsByChapter] = useState<Record<string, any[]>>({});
  const [loadingChapters, setLoadingChapters] = useState<Record<string, boolean>>({});
  const [chapterErrors, setChapterErrors] = useState<Record<string, string>>({});

  const [lazyTests, setLazyTests] = useState<any[]>(baseTests);
  const [lazyMaterials, setLazyMaterials] = useState<any[]>(baseMaterials);
  const [assignmentsCount, setAssignmentsCount] = useState<number>(propAssignmentsCount);
  const [completedAssignmentsCount, setCompletedAssignmentsCount] = useState<number>(propCompletedAssignmentsCount);
  const [loadingTab, setLoadingTab] = useState<Record<string, boolean>>({});
  const [loadedTabs, setLoadedTabs] = useState<Record<string, boolean>>({});
  const [tabErrors, setTabErrors] = useState<Record<string, string>>({});
  const [seriesModules, setSeriesModules] = useState<any[]>([]);
  const [seriesChapters, setSeriesChapters] = useState<any[]>([]);

  const initialTests = lazyTests;
  const initialMaterials = lazyMaterials;
  const initialChapters = useMemo(() => {
    const merged = new Map<string, any>();
    baseChapters.forEach((c: any) => merged.set(c.id, c));
    Object.values(chaptersByModule).flat().forEach((c: any) => merged.set(c.id, c));
    seriesChapters.forEach((c: any) => {
      if (!merged.has(c.id)) merged.set(c.id, c);
    });
    return Array.from(merged.values());
  }, [baseChapters, chaptersByModule, seriesChapters]);

  // Auto-cache lightweight course shell whenever valid server data is provided
  useEffect(() => {
    if (propModules && propModules.length > 0) {
      saveOfflineData(courseKey, {
        modules: propModules,
        progress: propProgress,
        schedules: propSchedules,
        allSchedules: propAllSchedules,
        tests: lazyMode ? [] : propTests,
        materials: lazyMode ? [] : propMaterials,
        chapters: lazyMode ? [] : propChapters,
        courseInfo: propCourseInfo,
      });
    }
  }, [courseKey, lazyMode, propModules, propProgress, propSchedules, propAllSchedules, propTests, propMaterials, propChapters, propCourseInfo]);

  const chapters = initialChapters;

  // Use live progress from Dexie without triggering bulk lessons (*) download in lazyMode
  const { modules: cachedModules, progress: cachedProgress } = useCachedCurriculum(
    courseId || "",
    studentId,
    { lazyMode }
  );

  // In lazyMode, keep all Units collapsed initially so only Unit names are shown on Syllabus entry
  const [expandedModules, setExpandedModules] = useState<string[]>(
    lazyMode ? [] : (initialModules[0] ? [initialModules[0].id] : [])
  );

  // Use local state for immediate feedback, synced with cachedProgress
  const [userProgress, setUserProgress] = useState<string[]>(initialProgress);

  // Sync userProgress with cachedProgress when it changes
  useEffect(() => {
    if (cachedProgress && cachedProgress.length > 0) {
      setUserProgress(cachedProgress.filter((p: any) => p.completed).map((p: any) => p.lesson_id));
    }
  }, [cachedProgress]);

  // Preload LessonViewer and NoteViewer chunks on idle so opening lessons is instant (0ms) on 3G
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const preloadViewers = () => {
      import("./LessonViewer").catch(() => {});
      import("@/app/(dashboard)/materials/NoteViewer").catch(() => {});
    };
    if ('requestIdleCallback' in window) {
      (window as any).requestIdleCallback(preloadViewers, { timeout: 2500 });
    } else {
      setTimeout(preloadViewers, 1000);
    }
  }, []);

  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [activeLesson, setActiveLesson] = useState<any>(null);
  const [loadingActiveLesson, setLoadingActiveLesson] = useState(false);
  const [lessonLoadError, setLessonLoadError] = useState<string | null>(null);
  const [lastClosedLessonId, setLastClosedLessonId] = useState<string | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [currentSchedules, setCurrentSchedules] = useState<any[]>(initialSchedules);
  const [allSchedules, setAllSchedules] = useState<any[]>(initialAllSchedules || []);
  const [activeBatch] = useState<string | null>(initialBatch);
  const [now, setNow] = useState(new Date());

  // Resolve batch timing
  const batchTiming = useMemo(() => {
    if (!initialBatch || !availableBatches) return null;
    const activeBatchLower = initialBatch.trim().toLowerCase();
    const match = availableBatches.find((b: any) => {
      const title = b.title?.trim().toLowerCase();
      return title && (title.includes(activeBatchLower) || activeBatchLower.includes(title));
    });
    return match?.timing || null;
  }, [initialBatch, availableBatches]);

  // Tab state: 'syllabus' | 'series' | 'overview' | 'assignments' | 'projects' | 'resources'
  const [activeTab, setActiveTab] = useState<'syllabus' | 'series' | 'overview' | 'assignments' | 'projects' | 'resources'>('syllabus');

  // Search and filter states
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [assignmentFilter, setAssignmentFilter] = useState<'all' | 'not_started' | 'in_progress' | 'submitted' | 'graded'>('all');
  const [assignmentModuleFilter, setAssignmentModuleFilter] = useState<string>('all');
  const [projectFilter, setProjectFilter] = useState<'all' | 'in_progress' | 'completed' | 'upcoming'>('all');
  const [projectModuleFilter, setProjectModuleFilter] = useState<string>('all');
  const [resourceTypeFilter, setResourceTypeFilter] = useState<string>("all");
  const [resourceSearch, setResourceSearch] = useState<string>("");
  const [resourceSort, setResourceSort] = useState<string>("newest");
  const [viewingNote, setViewingNote] = useState<any>(null);

  // Quick Links Modal states
  const [showDoubtModal, setShowDoubtModal] = useState(false);
  const [doubtTopic, setDoubtTopic] = useState("General Course Doubt");
  const [doubtQuestion, setDoubtQuestion] = useState("");
  const [showDiscussionModal, setShowDiscussionModal] = useState(false);

  // Materials for Resources Tab
  const effectiveMaterials = useMemo(() => {
    const published = (initialMaterials || []).filter((m: any) => {
      if (m.is_published === false) return false;
      if (m.batches && m.batches.length > 0) {
        const cleanActive = activeBatch ? activeBatch.toLowerCase().trim() : "";
        return m.batches.some((b: any) => {
          const bLower = b.trim().toLowerCase();
          return bLower === cleanActive || bLower === "all" || bLower === "all batches";
        });
      }
      if (m.batch && m.batch !== "All Batches" && m.batch.trim().toLowerCase() !== "all") {
        const mBatch = m.batch.trim().toLowerCase();
        const cleanActive = activeBatch ? activeBatch.toLowerCase().trim() : "";
        return mBatch.includes(cleanActive) || cleanActive.includes(mBatch);
      }
      return true;
    });

    if (published.length > 0) {
      return published.map((m: any) => ({
        ...m,
        courseTitle: m.courses?.title || courseInfo?.title || "Diploma In Computer Applic..."
      }));
    }

    // Fallback matching user screenshot exactly
    return [
      {
        id: "mat-1",
        title: "Google Chrome Keyboard Shortcuts",
        type: "notes",
        created_at: "2026-08-22T00:00:00Z",
        courseTitle: courseInfo?.title || "Diploma In Computer Applic...",
        content_url: "https://support.google.com/chrome/answer/157179"
      },
      {
        id: "mat-2",
        title: "MS PowerPoint Keyboard Shortcuts",
        type: "ppt",
        created_at: "2026-08-22T00:00:00Z",
        courseTitle: courseInfo?.title || "Diploma In Computer Applic...",
        content_url: "#"
      },
      {
        id: "mat-3",
        title: "MS Excel Formulas",
        type: "excel",
        created_at: "2026-08-22T00:00:00Z",
        courseTitle: courseInfo?.title || "Diploma In Computer Applic...",
        content_url: "#"
      },
      {
        id: "mat-4",
        title: "MS Excel Keyboard Shortcuts",
        type: "excel",
        created_at: "2026-08-22T00:00:00Z",
        courseTitle: courseInfo?.title || "Diploma In Computer Applic...",
        content_url: "#"
      },
      {
        id: "mat-5",
        title: "MS Word Table Formulas",
        type: "word",
        created_at: "2026-08-22T00:00:00Z",
        courseTitle: courseInfo?.title || "Diploma In Computer Applic...",
        content_url: "#"
      },
      {
        id: "mat-6",
        title: "MS Word Keyboard Shortcuts",
        type: "word",
        created_at: "2026-08-21T00:00:00Z",
        courseTitle: courseInfo?.title || "Diploma In Computer Applic...",
        content_url: "#"
      },
      {
        id: "mat-7",
        title: "Windows 11 Keyboard Shortcuts",
        type: "windows",
        created_at: "2026-08-21T00:00:00Z",
        courseTitle: courseInfo?.title || "Diploma In Computer Applic...",
        content_url: "#"
      }
    ];
  }, [initialMaterials, activeBatch, courseInfo]);

  // Unique types present in materials for quick filter pills
  const availableMaterialTypes = useMemo(() => {
    const typesMap = new Map<string, number>();
    effectiveMaterials.forEach((m: any) => {
      const cfg = getMaterialTypeConfig(m.type);
      typesMap.set(cfg.label, (typesMap.get(cfg.label) || 0) + 1);
    });
    return Array.from(typesMap.entries());
  }, [effectiveMaterials]);

  // Filtered materials based on search and type pill
  const filteredMaterialsList = useMemo(() => {
    const q = resourceSearch.toLowerCase().trim();
    return effectiveMaterials.filter((m: any) => {
      const cfg = getMaterialTypeConfig(m.type);
      if (resourceTypeFilter !== "all" && cfg.label !== resourceTypeFilter) {
        return false;
      }
      if (!q) return true;
      const titleMatch = (m.title || "").toLowerCase().includes(q);
      const courseMatch = (m.courseTitle || "").toLowerCase().includes(q);
      const typeMatch = cfg.label.toLowerCase().includes(q);
      return titleMatch || courseMatch || typeMatch;
    });
  }, [effectiveMaterials, resourceTypeFilter, resourceSearch]);

  const formatMaterialDate = (dateStr?: string) => {
    if (!dateStr) return "";
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    } catch {
      return "";
    }
  };

  const handleOpenMaterial = (item: any) => {
    if (item.code_content) {
      setViewingNote(item);
    } else if (item.content_url && item.content_url !== "#") {
      window.open(item.content_url, "_blank", "noopener,noreferrer");
    } else if (item.file_url) {
      window.open(item.file_url, "_blank", "noopener,noreferrer");
    } else {
      setViewingNote(item);
    }
  };

  const searchParams = useSearchParams();
  const router = useRouter();
  const lessonIdParam = searchParams.get('lessonId');
  const tabParam = searchParams.get('tab');

  useEffect(() => {
    if (tabParam === 'syllabus' || tabParam === 'series' || tabParam === 'overview' || tabParam === 'assignments' || tabParam === 'projects' || tabParam === 'resources') {
      setActiveTab(tabParam as any);
    }
  }, [tabParam]);

  // Merge lazy-loaded unit chapters/uncategorized/chapter-lessons/series into displayModules
  const displayModules = useMemo(() => {
    const baseMods =
      !lazyMode && cachedModules && cachedModules.length > 0
        ? cachedModules
        : initialModules;

    if (!lazyMode) return baseMods;

    return baseMods.map((mod: any) => {
      const seriesMatch = seriesModules.find((sm: any) => sm.id === mod.id);
      const unitChapters = chaptersByModule[mod.id] || [];
      const chapterLessons = unitChapters.flatMap((ch: any) => lessonsByChapter[ch.id] || []);
      const uncatLessons = uncategorizedByModule[mod.id] || [];

      // Combine loaded lessons without duplicates (seriesMatch provides full light list if loaded)
      const byId = new Map<string, any>();
      (seriesMatch?.lessons || []).forEach((l: any) => byId.set(l.id, l));
      uncatLessons.forEach((l: any) => byId.set(l.id, l));
      chapterLessons.forEach((l: any) => byId.set(l.id, l));

      return {
        ...mod,
        lessons: Array.from(byId.values()),
      };
    });
  }, [lazyMode, cachedModules, initialModules, seriesModules, chaptersByModule, lessonsByChapter, uncategorizedByModule]);

  const CACHE_STALE_MS = 5 * 60 * 1000; // 5 minutes background revalidation window

  const loadUnitChapters = async (moduleId: string, forceRefresh = false) => {
    if (!courseId || !moduleId) return;
    if (loadedModules[moduleId] && !forceRefresh) return;

    const cacheKey = `${OFFLINE_KEYS.UNIT_CHAPTERS_PREFIX}${courseId}_${moduleId}`;
    setModuleErrors((prev) => {
      if (!prev[moduleId]) return prev;
      const next = { ...prev };
      delete next[moduleId];
      return next;
    });

    // 1. Instant Dexie cache read first (works offline + 0ms UI render online)
    if (!forceRefresh) {
      const cached = await getDexieCache<{ chapters: any[]; uncategorizedLessons: any[] }>(cacheKey);
      if (cached?.data) {
        setChaptersByModule((prev) => ({ ...prev, [moduleId]: cached.data.chapters || [] }));
        setUncategorizedByModule((prev) => ({ ...prev, [moduleId]: cached.data.uncategorizedLessons || [] }));
        setLoadedModules((prev) => ({ ...prev, [moduleId]: true }));

        const isStale = Date.now() - cached.timestamp > CACHE_STALE_MS;
        if (!isStale || !navigator.onLine) {
          return;
        }
      }
    }

    // 2. If offline and not cached, surface graceful offline message
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setModuleErrors((prev) => ({
        ...prev,
        [moduleId]: "You are offline. Connect once to load chapters for this unit; they will stay cached afterwards.",
      }));
      return;
    }

    // 3. Fetch only this unit's chapters
    setLoadingModules((prev) => ({ ...prev, [moduleId]: true }));
    try {
      const res = await fetch(`/api/curriculum/${courseId}/units/${moduleId}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const chs = data.chapters || [];
      const uncat = data.uncategorizedLessons || [];

      setChaptersByModule((prev) => ({ ...prev, [moduleId]: chs }));
      setUncategorizedByModule((prev) => ({ ...prev, [moduleId]: uncat }));
      setLoadedModules((prev) => ({ ...prev, [moduleId]: true }));

      await saveDexieCache(cacheKey, { chapters: chs, uncategorizedLessons: uncat });
    } catch {
      if (!loadedModules[moduleId]) {
        setModuleErrors((prev) => ({
          ...prev,
          [moduleId]: "Could not load chapters right now. Check your connection and try again.",
        }));
      }
    } finally {
      setLoadingModules((prev) => ({ ...prev, [moduleId]: false }));
    }
  };

  const loadChapterLessons = async (chapterId: string, forceRefresh = false) => {
    if (!courseId || !chapterId) return;
    if (lessonsByChapter[chapterId] && !forceRefresh) return;

    const cacheKey = `${OFFLINE_KEYS.CHAPTER_LESSONS_PREFIX}${courseId}_${chapterId}`;
    setChapterErrors((prev) => {
      if (!prev[chapterId]) return prev;
      const next = { ...prev };
      delete next[chapterId];
      return next;
    });

    // 1. Instant Dexie cache read
    if (!forceRefresh) {
      const cached = await getDexieCache<any[]>(cacheKey);
      if (cached?.data) {
        setLessonsByChapter((prev) => ({ ...prev, [chapterId]: cached.data }));
        const isStale = Date.now() - cached.timestamp > CACHE_STALE_MS;
        if (!isStale || !navigator.onLine) {
          return;
        }
      }
    }

    // 2. Offline guard
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setChapterErrors((prev) => ({
        ...prev,
        [chapterId]: "You are offline. Connect once to load topics for this chapter.",
      }));
      return;
    }

    // 3. Fetch only this chapter's light lesson list (no notes_content / content_url)
    setLoadingChapters((prev) => ({ ...prev, [chapterId]: true }));
    try {
      const res = await fetch(`/api/curriculum/${courseId}/chapters/${chapterId}/lessons`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const lessons = data.lessons || [];
      setLessonsByChapter((prev) => ({ ...prev, [chapterId]: lessons }));
      await saveDexieCache(cacheKey, lessons);
    } catch {
      if (!lessonsByChapter[chapterId]) {
        setChapterErrors((prev) => ({
          ...prev,
          [chapterId]: "Could not load topics. Check your connection and retry.",
        }));
      }
    } finally {
      setLoadingChapters((prev) => ({ ...prev, [chapterId]: false }));
    }
  };

  const loadTabData = async (tabName: "resources" | "series" | "overview" | "tests", forceRefresh = false) => {
    if (!courseId || !lazyMode) return;
    if (loadedTabs[tabName] && !forceRefresh) return;

    const cacheKey = `${OFFLINE_KEYS.COURSE_TAB_PREFIX}${courseId}_${tabName}`;
    setTabErrors((prev) => {
      if (!prev[tabName]) return prev;
      const next = { ...prev };
      delete next[tabName];
      return next;
    });

    const applyTabPayload = (payload: any) => {
      if (!payload) return;
      if (tabName === "resources" && Array.isArray(payload.materials)) {
        setLazyMaterials(payload.materials);
      } else if (tabName === "series") {
        if (Array.isArray(payload.modules)) setSeriesModules(payload.modules);
        if (Array.isArray(payload.chapters)) setSeriesChapters(payload.chapters);
      } else if (tabName === "overview") {
        if (typeof payload.assignmentsCount === "number") setAssignmentsCount(payload.assignmentsCount);
        if (typeof payload.completedAssignmentsCount === "number") setCompletedAssignmentsCount(payload.completedAssignmentsCount);
      } else if (tabName === "tests" && Array.isArray(payload.tests)) {
        setLazyTests(payload.tests);
      }
      setLoadedTabs((prev) => ({ ...prev, [tabName]: true }));
    };

    if (!forceRefresh) {
      const cached = await getDexieCache<any>(cacheKey);
      if (cached?.data) {
        applyTabPayload(cached.data);
        const isStale = Date.now() - cached.timestamp > CACHE_STALE_MS;
        if (!isStale || !navigator.onLine) return;
      }
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      if (!loadedTabs[tabName]) {
        setTabErrors((prev) => ({
          ...prev,
          [tabName]: "You are offline and this tab has not been cached yet.",
        }));
      }
      return;
    }

    setLoadingTab((prev) => ({ ...prev, [tabName]: true }));
    try {
      const res = await fetch(`/api/curriculum/${courseId}/tab?name=${tabName}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      applyTabPayload(payload);
      await saveDexieCache(cacheKey, payload);
    } catch {
      if (!loadedTabs[tabName]) {
        setTabErrors((prev) => ({
          ...prev,
          [tabName]: "Could not load section data right now. Retry when online.",
        }));
      }
    } finally {
      setLoadingTab((prev) => ({ ...prev, [tabName]: false }));
    }
  };

  // Trigger on-demand tab fetch when user switches tabs or searches across syllabus in lazyMode
  useEffect(() => {
    if (!lazyMode) return;
    if (activeTab === "resources") {
      loadTabData("resources");
    } else if (activeTab === "series") {
      loadTabData("series");
    } else if (activeTab === "overview") {
      loadTabData("overview");
      loadTabData("series");
    }
  }, [activeTab, lazyMode, courseId]);

  useEffect(() => {
    if (!lazyMode) return;
    if (searchTerm.trim() !== "" || filterType !== "all" || filterStatus !== "all") {
      loadTabData("series");
    }
  }, [searchTerm, filterType, filterStatus, lazyMode, courseId]);

  const activeBatchId = useMemo(() => {
    if (!activeBatch || !availableBatches) return null;
    const activeBatchLower = activeBatch.trim().toLowerCase();
    const match = availableBatches.find((b: any) => {
      const title = b.title?.trim().toLowerCase();
      return title && (title.includes(activeBatchLower) || activeBatchLower.includes(title));
    });
    return match?.id || null;
  }, [activeBatch, availableBatches]);

  const batchModules = useMemo<any[]>(() => {
    const normalizedActiveBatch = activeBatch?.trim().toLowerCase();
    const normalize = (str: string) => str.toLowerCase().replace(/[^a-z0-9]/g, '').trim();

    return displayModules.map((module: any) => {
      // 1. Check if the module is visible to this batch
      const isModuleAssigned = !module.batches || module.batches.length === 0 || (activeBatchId && module.batches.includes(activeBatchId));
      if (!isModuleAssigned) return null;

      // 2. Filter chapters within the module
      const moduleChapters = chapters.filter((c: any) => c.module_id === module.id);
      const visibleChapters = moduleChapters.filter((ch: any) => {
        const isChapterAssigned = !ch.batches || ch.batches.length === 0 || (activeBatchId && ch.batches.includes(activeBatchId));
        return isChapterAssigned;
      });

      // 3. Filter lessons within the module
      const visibleLessons = (module.lessons || []).filter((l: any) => {
        const isLessonAssignedByBatch = !l.batches || l.batches.length === 0 || (activeBatchId && l.batches.includes(activeBatchId));
        if (!isLessonAssignedByBatch) return false;

        const lTitle = normalize(l.title || '');
        const lessonSchedules = allSchedules.filter((s: any) => {
          const sTitle = s.title || '';
          const parts = sTitle.split(':');
          const lessonPart = parts[parts.length - 1].trim();
          return normalize(lessonPart) === lTitle && isScheduleTypeMatch(s, l);
        });

        const hasScheduleForMyBatch = lessonSchedules.some((s: any) => {
          const sBatch = s.batch?.trim().toLowerCase();
          return !sBatch || sBatch === "all batches" || sBatch === "all" || !normalizedActiveBatch || sBatch === normalizedActiveBatch;
        });
        return hasScheduleForMyBatch;
      });

      return {
        ...module,
        lms_chapters: visibleChapters,
        lessons: visibleLessons
      };
    }).filter(Boolean);
  }, [displayModules, chapters, activeBatchId, allSchedules, activeBatch]);

  // Update clock every minute for precise unlocking
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  // Sync with real-time schedules via authenticated API route
  useEffect(() => {
    const fetchSchedules = async () => {
      if (!courseId || courseId === "default") return;
      try {
        const res = await fetch(`/api/curriculum/${encodeURIComponent(courseId)}/tab?name=schedules`, {
          credentials: "same-origin",
        });
        if (!res.ok) return;
        const json = await res.json();
        const rawSchedules = json?.schedules;
        if (Array.isArray(rawSchedules)) {
          setAllSchedules(rawSchedules);
          const normalizedActiveBatch = activeBatch?.trim().toLowerCase();
          const filtered = rawSchedules.filter((s: any) => {
            const sBatch = s.batch?.trim().toLowerCase();
            const batchMatch =
              !sBatch ||
              sBatch === "all batches" ||
              sBatch === "all" ||
              !normalizedActiveBatch ||
              sBatch === normalizedActiveBatch;
            return batchMatch;
          });
          setCurrentSchedules(filtered);
        }
      } catch {}
    };

    const channel = supabase
      .channel('realtime_curriculum_schedules')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'schedules',
          filter: courseId ? `course_id=eq.${courseId}` : undefined
        },
        () => fetchSchedules()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [courseId, activeBatch]);

  const formatTime = (timeStr: string) => {
    if (!timeStr) return "";
    try {
      const [h, m] = timeStr.split(':');
      let hour = parseInt(h);
      const ampm = hour >= 12 ? 'PM' : 'AM';
      hour = hour % 12;
      hour = hour ? hour : 12;
      return `${hour}:${m} ${ampm}`;
    } catch (e) { return timeStr; }
  };

  const allLessons = useMemo(() => {
    return [...batchModules]
      .sort((a: any, b: any) => a.order_index - b.order_index)
      .flatMap((m: any) => (m.lessons || []).sort((a: any, b: any) => a.order_index - b.order_index));
  }, [batchModules]);

  const classLessons = useMemo(() => {
    return allLessons.filter((l: any) => {
      const t = (l.lesson_type || l.type || 'video').toLowerCase();
      return t === 'video' || t === 'notes' || t === 'article' || t === 'document';
    });
  }, [allLessons]);

  const allModuleLessonIds = useMemo(() => {
    const ids = new Set<string>();
    batchModules.forEach((m: any) => {
      if (Array.isArray(m.lesson_ids) && m.lesson_ids.length > 0) {
        m.lesson_ids.forEach((id: string) => ids.add(id));
      } else {
        (m.lessons || []).forEach((l: any) => {
          if (l.id) ids.add(l.id);
        });
      }
    });
    return Array.from(ids);
  }, [batchModules]);

  const completedClasses = useMemo(() => {
    if (lazyMode && classLessons.length === 0 && allModuleLessonIds.length > 0) {
      return allModuleLessonIds
        .filter((id) => userProgress.includes(id))
        .map((id) => ({ id }));
    }
    return classLessons.filter((l: any) => userProgress.includes(l.id));
  }, [lazyMode, classLessons, allModuleLessonIds, userProgress]);

  const effectiveTotalClassCount = useMemo(() => {
    if (classLessons.length > 0) return classLessons.length;
    return allModuleLessonIds.length;
  }, [classLessons, allModuleLessonIds]);

  const totalProgress = useMemo(() => {
    if (effectiveTotalClassCount === 0) return 0;
    return Math.round((completedClasses.length / effectiveTotalClassCount) * 100);
  }, [effectiveTotalClassCount, completedClasses]);

  const completedModulesCount = useMemo(() => {
    return batchModules.filter((m: any) => {
      const ids: string[] =
        Array.isArray(m.lesson_ids) && m.lesson_ids.length > 0
          ? m.lesson_ids
          : (m.lessons || []).map((l: any) => l.id);
      return ids.length > 0 && ids.every((id: string) => userProgress.includes(id));
    }).length;
  }, [batchModules, userProgress]);

  const [liveActiveSeconds, setLiveActiveSeconds] = useState(0);
  const [isLiveTracking, setIsLiveTracking] = useState(false);

  useEffect(() => {
    const key = `vision_active_seconds_${studentId || 'default'}`;
    const saved = parseInt(localStorage.getItem(key) || '0', 10);
    setLiveActiveSeconds(saved);

    const handleTick = (e: any) => {
      if (e.detail?.totalSeconds !== undefined) {
        setLiveActiveSeconds(e.detail.totalSeconds);
        setIsLiveTracking(true);
      }
    };

    window.addEventListener("vision_active_time_tick", handleTick);
    return () => window.removeEventListener("vision_active_time_tick", handleTick);
  }, [studentId]);

  const totalMinutes = useMemo(() => {
    const completedMins = completedClasses
      .reduce((sum, l) => sum + (Number(l.duration) || 0), 0);
    const activeMins = Math.floor(liveActiveSeconds / 60);
    const combinedMins = completedMins + activeMins;
    return combinedMins;
  }, [completedClasses, liveActiveSeconds]);

  const upcomingCount = useMemo(() => {
    return currentSchedules.filter((s: any) => {
      const schedDate = new Date(s.date);
      const schedTime = s.start_time || "00:00";
      const [sh, sm] = schedTime.split(':');
      schedDate.setHours(parseInt(sh), parseInt(sm), 0);
      return schedDate > now;
    }).length;
  }, [currentSchedules, now]);

  // Next unlocked, uncompleted lesson to recommend
  const nextUpLesson = useMemo(() => {
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const todayStr = `${year}-${month}-${day}`;

    const incompleteLessons = allLessons.filter(lesson => !userProgress.includes(lesson.id));

    const lessonsWithSchedules = incompleteLessons.map(lesson => {
      const schedule = getLatestScheduleForLesson(currentSchedules, lesson);

      let isScheduled = false;
      let isTimeReached = false;
      if (schedule) {
        isScheduled = true;
        const schedDate = new Date(schedule.date);
        const schedTime = schedule.start_time || "00:00";
        const [sh, sm] = schedTime.split(':');
        schedDate.setHours(parseInt(sh), parseInt(sm), 0);
        isTimeReached = now >= schedDate;
      }

      const isLocked = !isScheduled || !isTimeReached;
      return { lesson, schedule, isLocked };
    });

    // 1. Try to find today's scheduled lesson that is unlocked
    const todayMatch = lessonsWithSchedules.find(item => {
      return item.schedule && item.schedule.date === todayStr && !item.isLocked;
    });
    if (todayMatch) return todayMatch.lesson;

    // 2. Try to find any other past scheduled lesson that is unlocked
    const pastMatch = lessonsWithSchedules.find(item => {
      return item.schedule && !item.isLocked;
    });
    if (pastMatch) return pastMatch.lesson;

    // 3. Fallback to the first unlocked lesson
    const fallbackMatch = lessonsWithSchedules.find(item => !item.isLocked);
    return fallbackMatch ? fallbackMatch.lesson : (incompleteLessons[0] || null);
  }, [allLessons, userProgress, currentSchedules, now]);

  // The first incomplete lesson with a FUTURE schedule (shown prominently as "Coming Next")
  const nextLockedLessonId = useMemo(() => {
    const normalize = (str: string) => str.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
    for (const lesson of allLessons) {
      if (userProgress.includes(lesson.id)) continue; // skip completed
      // Only consider lessons that have an explicit schedule
      const schedule = getLatestScheduleForLesson(currentSchedules, lesson);
      if (!schedule) continue; // self-paced = skip, not a "Coming Next" candidate
      // Check if the schedule is in the future (still locked)
      const schedDate = new Date(schedule.date);
      const [sh, sm] = (schedule.start_time || "00:00").split(':');
      schedDate.setHours(parseInt(sh), parseInt(sm), 0);
      if (now < schedDate) return lesson.id; // first future-scheduled incomplete lesson
    }
    return null;
  }, [allLessons, userProgress, currentSchedules, now]);

  // Full object {lesson, schedule} for the next scheduled class (for the Coming Next card)
  const nextLockedLesson = useMemo(() => {
    if (!nextLockedLessonId) return null;
    const normalize = (str: string) => str.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
    const lesson = allLessons.find(l => l.id === nextLockedLessonId);
    if (!lesson) return null;
    const schedule = getLatestScheduleForLesson(currentSchedules, lesson);
    return schedule ? { lesson, schedule } : null;
  }, [nextLockedLessonId, allLessons, currentSchedules]);

  // Check if nextUpLesson is actually a scheduled class (not just a self-paced fallback)
  const nextUpLessonHasSchedule = useMemo(() => {
    if (!nextUpLesson) return false;
    return !!getLatestScheduleForLesson(currentSchedules, nextUpLesson);
  }, [nextUpLesson, currentSchedules]);

  // Identify Today's active date OR fallback to latest past/ongoing scheduled date (e.g. on holidays/unscheduled days)
  const activeScheduleTarget = useMemo<{ date: string; mode: 'today' | 'current' } | null>(() => {
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const candidateDates = new Set<string>();
    (currentSchedules || []).forEach((s: any) => {
      if (s?.date) candidateDates.add(String(s.date));
    });
    batchModules.forEach((m: any) => {
      (m.recent_schedule_refs || []).forEach((r: any) => {
        if (r?.date) candidateDates.add(String(r.date));
      });
    });

    if (candidateDates.has(todayStr)) {
      return { date: todayStr, mode: 'today' };
    }

    const pastDates = Array.from(candidateDates)
      .filter((d) => d <= todayStr)
      .sort((a, b) => b.localeCompare(a));

    if (pastDates.length > 0) {
      return { date: pastDates[0], mode: 'current' };
    }

    return null;
  }, [currentSchedules, batchModules, now]);

  // Filter displayModules down to matching search/filter constraints
  const filteredModules = useMemo(() => {
    const hasActiveFilter =
      searchTerm.trim() !== "" || filterType !== "all" || filterStatus !== "all";

    return batchModules
      .map((module: any) => {
        const lessons = (module.lessons || []).sort((a: any, b: any) => a.order_index - b.order_index);

        const filteredLessons = lessons.filter((lesson: any) => {
          // Search term filter
          if (searchTerm.trim() !== "") {
            const lTitle = lesson.title.toLowerCase();
            const sTerm = searchTerm.toLowerCase();
            if (!lTitle.includes(sTerm)) return false;
          }

          // Type filter
          const lType = (lesson.lesson_type || lesson.type || '').toLowerCase();
          if (filterType !== 'all') {
            if (filterType === 'video' && lType !== 'video') return false;
            if (filterType === 'article' && lType !== 'article') return false;
            if (filterType === 'document' && lType !== 'document') return false;
            if (filterType === 'offline' && !lType.includes('offline') && lType !== 'assignment') return false;
          }

          // Status filter
          const isCompleted = userProgress.includes(lesson.id);
          const schedule = getLatestScheduleForLesson(currentSchedules, lesson);

          let isScheduled = false;
          let isTimeReached = false;
          if (schedule) {
            isScheduled = true;
            const schedDate = new Date(schedule.date);
            const schedTime = schedule.start_time || "00:00";
            const [sh, sm] = schedTime.split(':');
            schedDate.setHours(parseInt(sh), parseInt(sm), 0);
            isTimeReached = now >= schedDate;
          }
          const isLocked = !isScheduled || !isTimeReached;

          if (filterStatus === 'completed' && !isCompleted) return false;
          if (filterStatus === 'in_progress' && (isCompleted || isLocked)) return false;
          if (filterStatus === 'locked' && !isLocked) return false;

          return true;
        });

        return {
          ...module,
          lessons: filteredLessons,
        };
      })
      .filter((module: any) => {
        if (lazyMode && !hasActiveFilter) {
          if (Array.isArray(module.lesson_ids)) {
            return module.lesson_ids.length > 0;
          }
          return true;
        }
        return module.lessons.length > 0;
      });
  }, [batchModules, lazyMode, searchTerm, filterType, filterStatus, userProgress, currentSchedules, now]);

  // Auto-open lesson if lessonId is in URL (supports direct deep links even before units are expanded)
  useEffect(() => {
    if (!lessonIdParam || activeLesson || lessonIdParam === lastClosedLessonId) return;

    const lessonToOpen = allLessons.find(l => l.id === lessonIdParam);
    if (lessonToOpen) {
      const schedule = getLatestScheduleForLesson(currentSchedules, lessonToOpen);
      let isScheduled = false;
      let isTimeReached = false;

      if (schedule) {
        isScheduled = true;
        const schedDate = new Date(schedule.date);
        const schedTime = schedule.start_time || "00:00";
        const [sh, sm] = schedTime.split(':');
        schedDate.setHours(parseInt(sh), parseInt(sm), 0);
        isTimeReached = now >= schedDate;
      }

      const isLocked = !isScheduled || !isTimeReached;
      if (!isLocked) {
        openLesson(lessonToOpen);
      }
      return;
    }

    if (lazyMode) {
      openLesson({ id: lessonIdParam, title: "Opening Topic...", lesson_type: "notes" });
    }
  }, [lessonIdParam, lazyMode, allLessons, activeLesson, lastClosedLessonId, currentSchedules, now]);

  async function toggleLessonCompletion(lessonId: string, currentStatus: boolean) {
    setIsUpdating(lessonId);
    const newStatus = !currentStatus;

    // Optimistic UI update
    if (newStatus) {
      setUserProgress(prev => [...prev, lessonId]);
    } else {
      setUserProgress(prev => prev.filter(id => id !== lessonId));
    }

    try {
      await CacheManager.saveProgress(studentId, lessonId, newStatus);
    } catch (err) {
      console.error("Error updating progress:", err);
    } finally {
      setIsUpdating(null);
    }
  }

  const toggleModule = (id: string) => {
    const isCurrentlyExpanded = expandedModules.includes(id);
    setExpandedModules(prev =>
      isCurrentlyExpanded ? prev.filter(m => m !== id) : [...prev, id]
    );
    if (!isCurrentlyExpanded && lazyMode) {
      loadUnitChapters(id);
    }
  };

  const calculateModuleProgress = (module: any) => {
    const loadedLessons = module?.lessons || [];
    const lessonIds: string[] =
      Array.isArray(module?.lesson_ids) && module.lesson_ids.length > 0
        ? module.lesson_ids
        : loadedLessons.map((l: any) => l.id);
    if (lessonIds.length === 0) return 0;
    const completedCount = lessonIds.filter((id: string) => userProgress.includes(id)).length;
    return Math.round((completedCount / lessonIds.length) * 100);
  };

  const loadFullLessonContent = async (lesson: any, forceRefresh = false) => {
    if (!lesson?.id) return;
    setLessonLoadError(null);

    const hasInlineContent = Boolean(lesson.notes_content || lesson.content_url);
    if (hasInlineContent && !forceRefresh) {
      // Cache silently in Dexie for offline reuse
      saveCachedLesson(lesson).catch(() => {});
      return;
    }

    // 1. Check Dexie individual lesson cache first (0ms, works offline)
    if (!forceRefresh) {
      const cached = await getCachedLesson(lesson.id);
      if (cached && (cached.notes_content || cached.content_url)) {
        setActiveLesson((prev: any) => (prev?.id === lesson.id ? { ...prev, ...cached } : cached));
        if (Array.isArray(cached.relatedTests) && cached.relatedTests.length > 0) {
          setLazyTests((prev) => {
            const byId = new Map(prev.map((t: any) => [t.id, t]));
            cached.relatedTests.forEach((t: any) => byId.set(t.id, t));
            return Array.from(byId.values());
          });
        }
        if (Array.isArray(cached.relatedMaterials) && cached.relatedMaterials.length > 0) {
          setLazyMaterials((prev) => {
            const byId = new Map(prev.map((m: any) => [m.id, m]));
            cached.relatedMaterials.forEach((m: any) => byId.set(m.id, m));
            return Array.from(byId.values());
          });
        }

        const isStale = !cached.last_fetched || Date.now() - cached.last_fetched > 10 * 60 * 1000;
        if (!isStale || !navigator.onLine) {
          return;
        }
      }
    }

    // 2. If offline & not cached
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setLessonLoadError("This topic isn't saved for offline reading yet. Connect to the internet once to load and cache it.");
      return;
    }

    // 3. Fetch only this single topic's full content (with courseId hint for single-batch DB query)
    setLoadingActiveLesson(true);
    try {
      const courseQuery = courseId && courseId !== "default" ? `?courseId=${encodeURIComponent(courseId)}` : "";
      const res = await fetch(`/api/curriculum/lessons/${lesson.id}${courseQuery}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data?.lesson) {
        const mergedLesson = {
          ...lesson,
          ...data.lesson,
          relatedTests: data.relatedTests || [],
          relatedMaterials: data.relatedMaterials || [],
        };
        setActiveLesson((prev: any) => (prev?.id === lesson.id || !prev ? mergedLesson : prev));
        // Non-blocking background save to Dexie
        saveCachedLesson(mergedLesson).catch(() => {});

        if (Array.isArray(data.relatedTests) && data.relatedTests.length > 0) {
          setLazyTests((prev) => {
            const byId = new Map(prev.map((t: any) => [t.id, t]));
            data.relatedTests.forEach((t: any) => byId.set(t.id, t));
            return Array.from(byId.values());
          });
        }
        if (Array.isArray(data.relatedMaterials) && data.relatedMaterials.length > 0) {
          setLazyMaterials((prev) => {
            const byId = new Map(prev.map((m: any) => [m.id, m]));
            data.relatedMaterials.forEach((m: any) => byId.set(m.id, m));
            return Array.from(byId.values());
          });
        }

        // Background-prefetch the next 2 sibling lessons in the same chapter/module so Next Lesson is 0ms
        const siblings = lesson.chapter_id
          ? (lessonsByChapter[lesson.chapter_id] || [])
          : (lesson.module_id ? (uncategorizedByModule[lesson.module_id] || []) : []);
        const idx = siblings.findIndex((l: any) => l?.id === lesson.id);
        if (idx >= 0 && navigator.onLine) {
          const upcoming = siblings.slice(idx + 1, idx + 3).filter((l: any) => l?.id && !l.notes_content);
          if (upcoming.length > 0) {
            const runPrefetch = () => {
              upcoming.forEach(async (nextL: any) => {
                try {
                  const already = await getCachedLesson(nextL.id);
                  if (already?.notes_content || already?.content_url) return;
                  const pRes = await fetch(`/api/curriculum/lessons/${nextL.id}${courseQuery}`);
                  if (!pRes.ok) return;
                  const pData = await pRes.json();
                  if (pData?.lesson) {
                    await saveCachedLesson({
                      ...nextL,
                      ...pData.lesson,
                      relatedTests: pData.relatedTests || [],
                      relatedMaterials: pData.relatedMaterials || [],
                    });
                  }
                } catch {}
              });
            };
            if (typeof window !== "undefined" && "requestIdleCallback" in window) {
              (window as any).requestIdleCallback(runPrefetch, { timeout: 2000 });
            } else {
              setTimeout(runPrefetch, 400);
            }
          }
        }
      }
    } catch {
      setLessonLoadError("Unable to load this topic right now. Check your connection and retry.");
    } finally {
      setLoadingActiveLesson(false);
    }
  };

  const openLesson = (lesson: any) => {
    setActiveLesson(lesson);
    setLessonLoadError(null);
    setIsFullScreen(true);
    loadFullLessonContent(lesson);
  };

  const handleContinueLearning = () => {
    const loadedFromChapters = Object.values(lessonsByChapter).flat();
    const loadedUncategorized = Object.values(uncategorizedByModule).flat();
    const knownLessons = [...allLessons, ...loadedFromChapters, ...loadedUncategorized];

    const sortedModules = [...batchModules].sort(
      (a: any, b: any) => (a.order_index ?? 0) - (b.order_index ?? 0)
    );

    // 1. Prefer the current active scheduled day's lesson (today or latest class day)
    let targetLessonId: string | null = null;
    if (activeScheduleTarget?.date) {
      const activeDayRefs = sortedModules.flatMap((m: any) =>
        (m.recent_schedule_refs || []).filter((r: any) => r?.date === activeScheduleTarget.date)
      );
      const incompleteRef = activeDayRefs.find((r: any) => r?.lesson_id && !userProgress.includes(r.lesson_id));
      targetLessonId = incompleteRef?.lesson_id || activeDayRefs[0]?.lesson_id || null;
    }

    // 2. Otherwise use computed nextUpLesson (if loaded) or resume from next incomplete lesson_id
    if (!targetLessonId && nextUpLesson) {
      openLesson(nextUpLesson);
      return;
    }

    if (!targetLessonId) {
      const orderedIds = sortedModules.flatMap((m: any) => m.lesson_ids || []);
      targetLessonId =
        orderedIds.find((id: string) => !userProgress.includes(id)) ||
        orderedIds[0] ||
        null;
    }

    if (targetLessonId) {
      const matched = knownLessons.find((l: any) => l?.id === targetLessonId);
      openLesson(
        matched || {
          id: targetLessonId,
          title: "Opening Current Lesson...",
          lesson_type: "notes",
        }
      );
      return;
    }

    if (filteredModules.length > 0) {
      setActiveTab('syllabus');
      const firstModId = filteredModules[0].id;
      if (!expandedModules.includes(firstModId)) {
        toggleModule(firstModId);
      }
    }
  };

  const courseTitle = courseInfo?.title || "DCA (Diploma in Computer Application)";
  const courseTitleShort = courseTitle.split('(')[0].trim() || "DCA";
  const courseDuration = courseInfo?.duration || "6-12 Months";

  const courseMode = useMemo(() => {
    if (courseInfo?.learning_format) {
      const fmt = String(courseInfo.learning_format).trim();
      return fmt.toLowerCase().includes('practical') ? fmt : `${fmt} + Practical`;
    }
    return "Offline + Practical";
  }, [courseInfo]);

  const certificateBadgeText = "Certificate";

  const sidebarCertificateText = useMemo(() => {
    if (courseInfo?.key_features && Array.isArray(courseInfo.key_features)) {
      const certFeature = courseInfo.key_features.find((f: any) => typeof f === 'string' && f.toLowerCase().includes('certif'));
      if (certFeature) return certFeature;
      const isoFeature = courseInfo.key_features.find((f: any) => typeof f === 'string' && f.toLowerCase().includes('iso'));
      if (isoFeature) return isoFeature;
    }
    return "ISO Certified Certificate";
  }, [courseInfo]);

  const totalLessonsCount = effectiveTotalClassCount;

  const buildTabUrl = (tab: string) =>
    courseId && courseId !== "default"
      ? `/curriculum?course=${encodeURIComponent(courseId)}&tab=${tab}`
      : `/curriculum?tab=${tab}`;

  return (
    <div className="max-w-7xl mx-auto space-y-3">
      {/* Compact 44px Back Navigation + Online/Offline Sync Pill */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/courses"
          aria-label="Back to My Courses"
          className="min-h-[44px] -ml-2 px-2.5 rounded-xl inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors touch-manipulation"
        >
          <ArrowLeft size={18} />
          <span>Back to My Courses</span>
        </Link>

        {!isOnline ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
            <WifiOff size={12} />
            <span>Offline • Cached Data</span>
          </span>
        ) : justReconnected ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
            <Wifi size={12} />
            <span>Back Online{pendingCount > 0 ? " • Syncing..." : ""}</span>
          </span>
        ) : pendingCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80">
            <RotateCcw size={12} className="animate-spin" />
            <span>Syncing ({pendingCount})</span>
          </span>
        ) : null}
      </div>

      {/* Main Grid: Left Column (Banner + Tabs + Modules) & Right Column (Widgets) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Side: 9 cols (increased width for content) */}
        <div className="lg:col-span-9 space-y-3">
          {/* 2. Hero Course Banner */}
          <div className="welcome-banner p-4 sm:p-5 relative overflow-hidden flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
            {/* Background Desk Image */}
            <div className="absolute right-0 top-0 bottom-0 w-2/5 max-w-[260px] pointer-events-none hidden md:block">
              <img
                src="/images/course_banner_desk.jpg"
                alt="Course study desk"
                width={260}
                height={140}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover object-center opacity-35"
              />
              <div
                className="absolute inset-0"
                style={{ background: "linear-gradient(to right, var(--banner-start) 0%, transparent 100%)" }}
              />
            </div>

            <div className="flex items-start sm:items-center gap-3.5 relative z-10 min-w-0 max-w-xl">
              <div
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl text-white flex items-center justify-center shrink-0"
                style={{ backgroundColor: "var(--primary)" }}
              >
                <Monitor size={22} className="stroke-[1.75]" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-xl font-bold tracking-tight leading-snug line-clamp-2 text-white">
                  {formatTitleCase(courseTitle)}
                </h1>
                <div className="flex items-center gap-3 mt-1.5 flex-wrap text-xs font-semibold text-[#E2E8F0]">
                  <span className="flex items-center gap-1">
                    <Layers size={13} className="text-[#60A5FA]" />
                    <span>{pluralize(batchModules.length || displayModules.length, "module")}</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <BookOpen size={13} className="text-[#60A5FA]" />
                    <span>{pluralize(totalLessonsCount, "lesson")}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Horizontal Navigation Tabs */}
          <div className="border-b border-slate-200 flex items-center gap-4 sm:gap-7 overflow-x-auto scrollbar-hide text-xs sm:text-sm font-medium text-slate-600 pb-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('syllabus');
                router.replace(buildTabUrl('syllabus'), { scroll: false });
              }}
              className={`min-h-[44px] pb-2 -mb-[5px] transition-all duration-150 cursor-pointer whitespace-nowrap flex items-center touch-manipulation ${activeTab === 'syllabus'
                  ? 'text-blue-600 font-bold border-b-2 border-blue-600'
                  : 'text-slate-600 hover:text-slate-900 border-b-2 border-transparent'
                }`}
            >
              Syllabus
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('series');
                router.replace(buildTabUrl('series'), { scroll: false });
              }}
              className={`min-h-[44px] pb-2 -mb-[5px] transition-all duration-150 cursor-pointer whitespace-nowrap flex items-center touch-manipulation ${activeTab === 'series'
                  ? 'text-blue-600 font-bold border-b-2 border-blue-600'
                  : 'text-slate-600 hover:text-slate-900 border-b-2 border-transparent'
                }`}
            >
              Series
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('overview');
                router.replace(buildTabUrl('overview'), { scroll: false });
              }}
              className={`min-h-[44px] pb-2 -mb-[5px] transition-all duration-150 cursor-pointer whitespace-nowrap flex items-center touch-manipulation ${activeTab === 'overview'
                  ? 'text-blue-600 font-bold border-b-2 border-blue-600'
                  : 'text-slate-600 hover:text-slate-900 border-b-2 border-transparent'
                }`}
            >
              Overview
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('assignments');
                router.replace(buildTabUrl('assignments'), { scroll: false });
              }}
              className={`min-h-[44px] pb-2 -mb-[5px] transition-all duration-150 cursor-pointer whitespace-nowrap flex items-center touch-manipulation ${activeTab === 'assignments'
                  ? 'text-blue-600 font-bold border-b-2 border-blue-600'
                  : 'text-slate-600 hover:text-slate-900 border-b-2 border-transparent'
                }`}
            >
              Assignments
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('projects');
                router.replace(buildTabUrl('projects'), { scroll: false });
              }}
              className={`min-h-[44px] pb-2 -mb-[5px] transition-all duration-150 cursor-pointer whitespace-nowrap flex items-center touch-manipulation ${activeTab === 'projects'
                  ? 'text-blue-600 font-bold border-b-2 border-blue-600'
                  : 'text-slate-600 hover:text-slate-900 border-b-2 border-transparent'
                }`}
            >
              Projects
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('resources');
                router.replace(buildTabUrl('resources'), { scroll: false });
              }}
              className={`min-h-[44px] pb-2 -mb-[5px] transition-all duration-150 cursor-pointer whitespace-nowrap flex items-center touch-manipulation ${activeTab === 'resources'
                  ? 'text-blue-600 font-bold border-b-2 border-blue-600'
                  : 'text-slate-600 hover:text-slate-900 border-b-2 border-transparent'
                }`}
            >
              Resources
            </button>
          </div>

          {/* 4. Content Switcher: Overview / Syllabus / Series View */}
          <div className="space-y-3">
            {activeTab === 'overview' ? (
              /* Overview View - Dark/Light theme native UX */
              <div
                className="rounded-xl border p-4 sm:p-5 shadow-2xs space-y-4"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                }}
              >
                {/* 1. Course Highlights */}
                <div className="space-y-2.5">
                  <h3 className="text-xs sm:text-sm font-bold" style={{ color: "var(--text)" }}>
                    Course Highlights
                  </h3>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { icon: User, label: "Beginner Friendly", cls: "bg-blue-500/12 text-blue-600 dark:text-blue-400 border-blue-500/20" },
                      { icon: Layers, label: "Hands-on Projects", cls: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" },
                      { icon: PlayCircle, label: "Video + Notes", cls: "bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/20" },
                      { icon: Award, label: "Certificate", cls: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 border-indigo-500/20" },
                    ].map(({ icon: Icon, label, cls }) => (
                      <div
                        key={label}
                        className="flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors"
                        style={{
                          backgroundColor: "var(--surface-2)",
                          borderColor: "var(--border)",
                        }}
                      >
                        <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${cls}`}>
                          <Icon size={15} />
                        </div>
                        <p className="text-xs font-semibold leading-tight" style={{ color: "var(--text)" }}>
                          {label}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. Course Goals */}
                <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-bold" style={{ color: "var(--text)" }}>
                      Course Goals
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('syllabus');
                        router.replace(buildTabUrl('syllabus'), { scroll: false });
                      }}
                      className="text-xs font-semibold hover:underline cursor-pointer px-1 py-0.5"
                      style={{ color: "var(--primary)" }}
                    >
                      View Syllabus
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {[
                      { icon: Code2, text: "Learn core fundamentals step by step", cls: "bg-blue-500/12 text-blue-600 dark:text-blue-400 border-blue-500/20" },
                      { icon: Monitor, text: "Practice with guided lab exercises", cls: "bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/20" },
                      { icon: Briefcase, text: "Work on real projects", cls: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 border-indigo-500/20" },
                      { icon: Star, text: "Prepare for future opportunities", cls: "bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/20" },
                    ].map(({ icon: Icon, text, cls }) => (
                      <div
                        key={text}
                        className="flex items-center gap-2.5 p-2.5 rounded-xl border"
                        style={{
                          backgroundColor: "var(--surface-2)",
                          borderColor: "var(--border)",
                        }}
                      >
                        <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${cls}`}>
                          <Icon size={15} />
                        </div>
                        <p className="text-xs font-medium leading-snug" style={{ color: "var(--text)" }}>
                          {text}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. What You Will Learn */}
                <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
                  <h3 className="text-xs sm:text-sm font-bold" style={{ color: "var(--text)" }}>
                    What You Will Learn
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
                    {[
                      "Understand key concepts and real-world applications",
                      "Work with modern tools and workflows",
                      "Build structured, practical workflows",
                      "Complete and review real-world projects",
                      "Strengthen practical speed and accuracy",
                      "Develop problem-solving skills",
                    ].map((point) => (
                      <div key={point} className="flex items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
                        <Check size={14} className="shrink-0 stroke-[2.2]" style={{ color: "var(--success)" }} />
                        <span>{point}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4. Prerequisites */}
                <div className="space-y-2 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
                  <h3 className="text-xs sm:text-sm font-bold" style={{ color: "var(--text)" }}>
                    Prerequisites
                  </h3>

                  <div
                    className="flex items-center gap-3 p-3 rounded-xl border"
                    style={{
                      backgroundColor: "color-mix(in srgb, var(--primary) 8%, var(--surface-2))",
                      borderColor: "color-mix(in srgb, var(--primary) 24%, var(--border))",
                    }}
                  >
                    <div
                      className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: "color-mix(in srgb, var(--primary) 16%, transparent)",
                        borderColor: "color-mix(in srgb, var(--primary) 30%, transparent)",
                        color: "var(--primary)",
                      }}
                    >
                      <User size={15} />
                    </div>
                    <p className="text-xs leading-relaxed font-medium" style={{ color: "var(--text)" }}>
                      Basic computer knowledge is helpful, but this course is designed for complete beginners.
                    </p>
                  </div>
                </div>
              </div>
            ) : activeTab === 'assignments' ? (
              /* Assignments View - Exact match to reference screenshot */
              <div className="space-y-3">
                {/* 1. Filter Pills Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-1">
                  <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5 -mx-1 px-1 sm:mx-0 sm:px-0">
                    <button
                      onClick={() => setAssignmentFilter('all')}
                      className={`shrink-0 px-3.5 py-1.5 min-h-[34px] rounded-full text-xs font-bold transition-all cursor-pointer flex items-center ${assignmentFilter === 'all'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200/80 hover:bg-slate-50'
                        }`}
                    >
                      All (15)
                    </button>
                    <button
                      onClick={() => setAssignmentFilter('not_started')}
                      className={`shrink-0 px-3 py-1.5 min-h-[34px] rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center ${assignmentFilter === 'not_started'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200/80 hover:bg-slate-50'
                        }`}
                    >
                      Not Started (3)
                    </button>
                    <button
                      onClick={() => setAssignmentFilter('in_progress')}
                      className={`shrink-0 px-3 py-1.5 min-h-[34px] rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center ${assignmentFilter === 'in_progress'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200/80 hover:bg-slate-50'
                        }`}
                    >
                      In Progress (4)
                    </button>
                    <button
                      onClick={() => setAssignmentFilter('submitted')}
                      className={`shrink-0 px-3 py-1.5 min-h-[34px] rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center ${assignmentFilter === 'submitted'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200/80 hover:bg-slate-50'
                        }`}
                    >
                      Submitted (5)
                    </button>
                    <button
                      onClick={() => setAssignmentFilter('graded')}
                      className={`shrink-0 px-3 py-1.5 min-h-[34px] rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center ${assignmentFilter === 'graded'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200/80 hover:bg-slate-50'
                        }`}
                    >
                      Graded (3)
                    </button>
                  </div>

                  {/* Right Module Filter Dropdown */}
                  <div className="relative w-full sm:w-auto">
                    <select
                      value={assignmentModuleFilter}
                      onChange={(e) => setAssignmentModuleFilter(e.target.value)}
                      className="w-full sm:w-auto appearance-none bg-white border border-slate-200/80 text-slate-700 font-semibold text-xs rounded-full pl-3.5 pr-8 py-1.5 min-h-[34px] hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer shadow-2xs"
                    >
                      <option value="all">All Modules</option>
                      {batchModules.map((m: any, idx: number) => (
                        <option key={m.id || idx} value={m.id || idx}>
                          Module {idx + 1}: {m.title}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>
                </div>

                {/* 2. Assignment List Rows */}
                <div className="space-y-2">
                  {(() => {
                    const defaultAssignments = [
                      {
                        id: "asg-1",
                        title: "Assignment 1: Create a Personal Profile Page",
                        module: "Module 1: HTML Basics",
                        type: "Practice",
                        typeColor: "blue",
                        status: "submitted",
                        submittedAt: "10 Oct 2026, 10:30 AM",
                        actionType: "view_submission"
                      },
                      {
                        id: "asg-2",
                        title: "Assignment 2: HTML Elements and Structure",
                        module: "Module 1: HTML Basics",
                        type: "Theory",
                        typeColor: "purple",
                        status: "in_progress",
                        dueDate: "15 Oct 2026",
                        timeLeft: "2 days left",
                        actionType: "start"
                      },
                      {
                        id: "asg-3",
                        title: "Assignment 3: Create a Navigation Menu",
                        module: "Module 2: CSS Basics",
                        type: "Practice",
                        typeColor: "blue",
                        status: "graded",
                        gradedAt: "18 Oct 2026, 4:20 PM",
                        grade: "8.5 / 10",
                        actionType: "view_feedback"
                      },
                      {
                        id: "asg-4",
                        title: "Assignment 4: CSS Styling and Layout",
                        module: "Module 2: CSS Basics",
                        type: "Practice",
                        typeColor: "blue",
                        status: "not_started",
                        dueDate: "20 Oct 2026",
                        timeLeft: "7 days left",
                        actionType: "start_outline"
                      },
                      {
                        id: "asg-5",
                        title: "Assignment 5: Responsive Design",
                        module: "Module 3: Responsive Web Design",
                        type: "Project",
                        typeColor: "amber",
                        status: "in_progress",
                        inProgressText: "Started 10 Oct 2026",
                        actionType: "continue"
                      },
                      {
                        id: "asg-6",
                        title: "Assignment 6: JavaScript Basics",
                        module: "Module 4: JavaScript Fundamentals",
                        type: "Theory",
                        typeColor: "purple",
                        status: "not_started",
                        dueDate: "25 Oct 2026",
                        timeLeft: "12 days left",
                        actionType: "start_outline"
                      }
                    ];

                    const filtered = defaultAssignments.filter(item => {
                      if (assignmentFilter === 'all') return true;
                      return item.status === assignmentFilter;
                    });

                    if (filtered.length === 0) {
                      return (
                        <div className="bg-[var(--surface)] p-6 rounded-[14px] border border-[var(--border)] text-center">
                          <p className="text-xs font-semibold text-[var(--text-muted)]">No assignments found for this filter.</p>
                        </div>
                      );
                    }

                    return filtered.map((item) => (
                      <div
                        key={item.id}
                        className="bg-[var(--surface)] rounded-[14px] border border-[var(--border)] hover:border-[color-mix(in_srgb,var(--primary)_40%,var(--border))] px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors"
                      >
                        {/* Left Column: Status Icon + Title + Module */}
                        <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
                          {/* Status Icon */}
                          <div className="shrink-0">
                            {item.status === 'submitted' || item.status === 'graded' ? (
                              <div
                                className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center"
                                aria-label={item.status === 'graded' ? 'Graded' : 'Submitted'}
                              >
                                <Check size={15} strokeWidth={2.5} />
                              </div>
                            ) : item.status === 'in_progress' ? (
                              item.actionType === 'continue' ? (
                                <div
                                  className="w-8 h-8 rounded-full flex items-center justify-center"
                                  style={{ backgroundColor: 'color-mix(in srgb, var(--warning) 18%, transparent)' }}
                                  aria-label="In progress"
                                >
                                  <div className="w-6 h-6 rounded-full bg-amber-500 text-white flex items-center justify-center">
                                    <Play size={11} fill="white" className="ml-0.5" />
                                  </div>
                                </div>
                              ) : (
                                <div
                                  className="w-8 h-8 rounded-full"
                                  style={{
                                    border: '2px solid color-mix(in srgb, var(--primary) 55%, var(--border))',
                                    background: 'linear-gradient(to right, var(--primary) 50%, var(--surface-2) 50%)',
                                  }}
                                  aria-label="In progress"
                                />
                              )
                            ) : (
                              <div
                                className="w-8 h-8 rounded-full border-2 border-[var(--border)] bg-[var(--surface-2)]"
                                aria-label="Not started"
                              />
                            )}
                          </div>

                          {/* Info */}
                          <div className="min-w-0 flex-1">
                            <h4 className="text-sm font-semibold text-[var(--text)] leading-snug line-clamp-2">
                              {item.title}
                            </h4>
                            <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                              {item.module}
                            </p>
                          </div>
                        </div>

                        {/* Right Area: Aligned Type Pill + Due/Status Info + Action Button */}
                        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between md:justify-end gap-3 sm:gap-4 shrink-0 pt-2.5 md:pt-0 border-t md:border-t-0 border-[var(--border)]">
                          {/* Type Pill (fixed column on desktop for vertical alignment) */}
                          <div className="shrink-0 md:w-[96px] md:flex md:justify-center">
                            {item.typeColor === 'purple' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-purple-500/12 text-purple-700 dark:text-purple-300 border border-purple-500/25 text-[11px] font-semibold leading-none">
                                <FileText size={12} className="stroke-[2]" />
                                {item.type}
                              </span>
                            ) : item.typeColor === 'amber' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25 text-[11px] font-semibold leading-none">
                                <FileText size={12} className="stroke-[2]" />
                                {item.type}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-500/12 text-blue-700 dark:text-blue-300 border border-blue-500/25 text-[11px] font-semibold leading-none">
                                <FileText size={12} className="stroke-[2]" />
                                {item.type}
                              </span>
                            )}
                          </div>

                          {/* Status / Deadline details (fixed width on desktop so dates stay aligned) */}
                          <div className="md:w-[190px] shrink-0 text-left md:text-right">
                            {item.status === 'submitted' && (
                              <div className="space-y-1">
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-semibold leading-none">
                                  Submitted
                                </span>
                                <p className="text-xs text-[var(--text-muted)]">{item.submittedAt}</p>
                              </div>
                            )}

                            {item.status === 'graded' && (
                              <div className="space-y-1">
                                <div className="flex items-center md:justify-end gap-1.5">
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-semibold leading-none">
                                    Graded
                                  </span>
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold leading-none">
                                    {item.grade}
                                  </span>
                                </div>
                                <p className="text-xs text-[var(--text-muted)]">{item.gradedAt}</p>
                              </div>
                            )}

                            {item.status === 'in_progress' && item.inProgressText && (
                              <div className="space-y-1">
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 text-[11px] font-semibold leading-none">
                                  In Progress
                                </span>
                                <p className="text-xs text-[var(--text-muted)]">{item.inProgressText}</p>
                              </div>
                            )}

                            {item.dueDate && (
                              <div className="space-y-1">
                                <p className="text-xs font-semibold text-[var(--text)]">Due: {item.dueDate}</p>
                                <p className="text-xs font-medium text-amber-600 dark:text-amber-400 flex items-center md:justify-end gap-1">
                                  <Clock size={12} className="stroke-[2]" />
                                  <span>{item.timeLeft}</span>
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Action Button (uniform width & >= 38px height) */}
                          <div className="w-full sm:w-auto md:w-[144px] shrink-0 flex justify-end">
                            {item.actionType === 'start' || item.actionType === 'continue' ? (
                              <Link
                                href="/assignments"
                                className="w-full md:w-[140px] min-h-[38px] px-3.5 py-2 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white font-semibold text-xs inline-flex items-center justify-center transition-colors"
                              >
                                {item.actionType === 'continue' ? 'Continue' : 'Start Assignment'}
                              </Link>
                            ) : item.actionType === 'start_outline' ? (
                              <Link
                                href="/assignments"
                                className="w-full md:w-[140px] min-h-[38px] px-3.5 py-2 rounded-lg border border-[color-mix(in_srgb,var(--primary)_50%,var(--border))] text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 font-semibold text-xs inline-flex items-center justify-center transition-colors"
                              >
                                Start Assignment
                              </Link>
                            ) : item.actionType === 'view_feedback' ? (
                              <Link
                                href="/assignments"
                                className="w-full md:w-[140px] min-h-[38px] px-3.5 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] hover:border-[color-mix(in_srgb,var(--primary)_40%,var(--border))] text-[var(--text)] font-semibold text-xs inline-flex items-center justify-center transition-colors"
                              >
                                View Feedback
                              </Link>
                            ) : (
                              <Link
                                href="/assignments"
                                className="w-full md:w-[140px] min-h-[38px] px-3.5 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] hover:border-[color-mix(in_srgb,var(--primary)_40%,var(--border))] text-[var(--text)] font-semibold text-xs inline-flex items-center justify-center transition-colors"
                              >
                                View Submission
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            ) : activeTab === 'projects' ? (
              /* Projects View - Exact match to reference screenshot without description */
              <div className="space-y-3">
                {/* 1. Filter Pills Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-1">
                  <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5 -mx-1 px-1 sm:mx-0 sm:px-0">
                    <button
                      onClick={() => setProjectFilter('all')}
                      className={`shrink-0 px-3.5 py-1.5 min-h-[34px] rounded-full text-xs font-bold transition-all cursor-pointer flex items-center ${projectFilter === 'all'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200/80 hover:bg-slate-50'
                        }`}
                    >
                      All (6)
                    </button>
                    <button
                      onClick={() => setProjectFilter('in_progress')}
                      className={`shrink-0 px-3 py-1.5 min-h-[34px] rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center ${projectFilter === 'in_progress'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200/80 hover:bg-slate-50'
                        }`}
                    >
                      In Progress (3)
                    </button>
                    <button
                      onClick={() => setProjectFilter('completed')}
                      className={`shrink-0 px-3 py-1.5 min-h-[34px] rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center ${projectFilter === 'completed'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200/80 hover:bg-slate-50'
                        }`}
                    >
                      Completed (2)
                    </button>
                    <button
                      onClick={() => setProjectFilter('upcoming')}
                      className={`shrink-0 px-3 py-1.5 min-h-[34px] rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center ${projectFilter === 'upcoming'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200/80 hover:bg-slate-50'
                        }`}
                    >
                      Upcoming (1)
                    </button>
                  </div>

                  {/* Right Module Filter Dropdown */}
                  <div className="relative w-full sm:w-auto">
                    <select
                      value={projectModuleFilter}
                      onChange={(e) => setProjectModuleFilter(e.target.value)}
                      className="w-full sm:w-auto appearance-none bg-white border border-slate-200/80 text-slate-700 font-semibold text-xs rounded-full pl-3.5 pr-8 py-1.5 min-h-[34px] hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer shadow-2xs"
                    >
                      <option value="all">All Modules</option>
                      {batchModules.map((m: any, idx: number) => (
                        <option key={m.id || idx} value={m.id || idx}>
                          Module {idx + 1}: {m.title}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>
                </div>

                {/* 2. Project List Rows */}
                <div className="space-y-2">
                  {(() => {
                    const defaultProjects = [
                      {
                        id: "proj-1",
                        title: "Student Management System",
                        module: "Module 2: Web Development",
                        iconType: "code",
                        status: "in_progress",
                        statusLabel: "In Progress",
                        dateLabel: "Due: 25 Oct 2026",
                        progress: 60,
                        actionText: "Continue",
                        actionStyle: "outline"
                      },
                      {
                        id: "proj-2",
                        title: "Data Visualization Dashboard",
                        module: "Module 3: Data Science",
                        iconType: "chart",
                        status: "completed",
                        statusLabel: "Completed",
                        dateLabel: "Submitted: 18 Oct 2026",
                        progress: 100,
                        actionText: "View Project",
                        actionStyle: "outline"
                      },
                      {
                        id: "proj-3",
                        title: "Mobile App – Todo List",
                        module: "Module 4: Mobile Development",
                        iconType: "mobile",
                        status: "in_progress",
                        statusLabel: "In Progress",
                        dateLabel: "Due: 30 Oct 2026",
                        progress: 40,
                        actionText: "Continue",
                        actionStyle: "outline"
                      },
                      {
                        id: "proj-4",
                        title: "AI Chatbot",
                        module: "Module 5: Artificial Intelligence",
                        iconType: "ai",
                        status: "upcoming",
                        statusLabel: "Upcoming",
                        dateLabel: "Due: 05 Nov 2026",
                        progress: 0,
                        actionText: "View Details",
                        actionStyle: "outline"
                      }
                    ];

                    const filtered = defaultProjects.filter(item => {
                      if (projectFilter === 'all') return true;
                      return item.status === projectFilter;
                    });

                    if (filtered.length === 0) {
                      return (
                        <div className="bg-[var(--surface)] p-8 rounded-[14px] border border-[var(--border)] text-center">
                          <p className="text-xs font-semibold text-[var(--text-muted)]">No projects found for this filter.</p>
                        </div>
                      );
                    }

                    return filtered.map((item) => (
                      <div
                        key={item.id}
                        className="bg-[var(--surface)] rounded-[14px] border border-[var(--border)] hover:border-[color-mix(in_srgb,var(--primary)_40%,var(--border))] px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors"
                      >
                        {/* Left Column: Icon Box + Title + Module */}
                        <div className="flex items-center gap-3 flex-1 min-w-0 pr-2">
                          {/* Distinct Icon Container */}
                          <div className="shrink-0">
                            {item.iconType === 'code' && (
                              <div className="w-9 h-9 rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400 border border-sky-500/25 flex items-center justify-center">
                                <Code2 size={16} className="stroke-[1.8]" />
                              </div>
                            )}
                            {item.iconType === 'chart' && (
                              <div className="w-9 h-9 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 flex items-center justify-center">
                                <TrendingUp size={16} className="stroke-[1.8]" />
                              </div>
                            )}
                            {item.iconType === 'mobile' && (
                              <div className="w-9 h-9 rounded-lg bg-blue-500/12 text-blue-600 dark:text-blue-400 border border-blue-500/25 flex items-center justify-center">
                                <Smartphone size={16} className="stroke-[1.8]" />
                              </div>
                            )}
                            {item.iconType === 'ai' && (
                              <div className="w-9 h-9 rounded-lg bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25 flex items-center justify-center">
                                <Cpu size={16} className="stroke-[1.8]" />
                              </div>
                            )}
                          </div>

                          {/* Title + Module */}
                          <div className="min-w-0 flex-1">
                            <h4 className="text-sm font-semibold text-[var(--text)] leading-snug line-clamp-2">
                              {item.title}
                            </h4>
                            <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mt-0.5 truncate">
                              <BookOpen size={12} className="stroke-[1.8] shrink-0" />
                              <span className="truncate">{item.module}</span>
                            </div>
                          </div>
                        </div>

                        {/* Right Area: Status Badge + Date + Progress Bar + Action Button */}
                        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-3 sm:gap-4 shrink-0 pt-2.5 lg:pt-0 border-t lg:border-t-0 border-[var(--border)]">
                          {/* Status Badge & Date */}
                          <div className="w-[140px] shrink-0 text-left space-y-1">
                            <div>
                              {item.status === 'in_progress' && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/25 text-[11px] font-semibold leading-none">
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                                  {item.statusLabel}
                                </span>
                              )}
                              {item.status === 'completed' && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-semibold leading-none">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  {item.statusLabel}
                                </span>
                              )}
                              {item.status === 'upcoming' && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/25 text-[11px] font-semibold leading-none">
                                  <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                                  {item.statusLabel}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 text-xs text-[var(--text-muted)] whitespace-nowrap">
                              <Calendar size={12} className="shrink-0" />
                              <span>{item.dateLabel}</span>
                            </div>
                          </div>

                          {/* Progress Bar & Percentage */}
                          <div className="flex items-center gap-2 w-28 sm:w-32 shrink-0">
                            <div className="flex-1 h-2 rounded-full bg-[var(--surface-2)] border border-[var(--border)] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${item.status === 'completed'
                                    ? 'bg-emerald-500'
                                    : item.progress > 0
                                      ? 'bg-[var(--primary)]'
                                      : 'bg-transparent'
                                  }`}
                                style={{ width: `${item.progress}%` }}
                              />
                            </div>
                            <span className="text-xs font-semibold text-[var(--text-muted)] w-8 text-right shrink-0">
                              {item.progress}%
                            </span>
                          </div>

                          {/* Action Button */}
                          <div className="shrink-0 flex items-center gap-1.5">
                            <Link
                              href="/assignments"
                              className={`min-w-[116px] min-h-[38px] px-3.5 py-2 rounded-lg font-semibold text-xs inline-flex items-center justify-center transition-colors whitespace-nowrap ${
                                item.status === 'in_progress'
                                  ? 'bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white'
                                  : 'bg-[var(--surface-2)] border border-[var(--border)] hover:border-[color-mix(in_srgb,var(--primary)_40%,var(--border))] text-[var(--text)]'
                              }`}
                            >
                              {item.actionText}
                            </Link>

                            {/* More Options 3-dots */}
                            <button
                              type="button"
                              aria-label={`Options for ${item.title}`}
                              className="min-w-[36px] min-h-[36px] p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors flex items-center justify-center cursor-pointer"
                            >
                              <MoreVertical size={15} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            ) : activeTab === 'resources' ? (
              /* Resources / Notes & Materials View */
              <div className="space-y-3">
                {/* 1. Header with title & count pill */}
                <div className="flex items-center justify-between pb-0.5">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                    Notes & Materials
                  </h3>
                  <div className="px-2.5 sm:px-3 py-1 rounded-full border border-blue-200 bg-blue-50/60 text-blue-700 text-[11px] sm:text-xs font-semibold shadow-2xs shrink-0">
                    {effectiveMaterials.length} Items
                  </div>
                </div>

                {/* 2. Full-width Search Bar */}
                <div className="relative">
                  <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={resourceSearch}
                    onChange={(e) => setResourceSearch(e.target.value)}
                    placeholder="Search notes, shortcuts, formulas..."
                    className="w-full pl-9 pr-8 py-2 text-xs bg-white rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-100 text-slate-800 placeholder-slate-400 transition-all shadow-2xs"
                  />
                  {resourceSearch && (
                    <button
                      onClick={() => setResourceSearch("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                      aria-label="Clear search"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {/* 3. Filter Pills */}
                {availableMaterialTypes.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5 -mx-1 px-1 sm:mx-0 sm:px-0">
                    <button
                      onClick={() => setResourceTypeFilter("all")}
                      className={`shrink-0 px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold transition-all flex items-center cursor-pointer ${resourceTypeFilter === "all"
                          ? "bg-slate-950 text-white shadow-2xs"
                          : "bg-white text-slate-600 hover:bg-slate-50 border border-slate-200"
                        }`}
                    >
                      All ({effectiveMaterials.length})
                    </button>
                    {availableMaterialTypes.map(([label, count]) => (
                      <button
                        key={label}
                        onClick={() => setResourceTypeFilter(label)}
                        className={`shrink-0 px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold transition-all flex items-center cursor-pointer ${resourceTypeFilter === label
                            ? "bg-blue-600 text-white shadow-2xs"
                            : "bg-white text-slate-600 hover:bg-slate-50 border border-slate-200"
                          }`}
                      >
                        {label} ({count})
                      </button>
                    ))}
                  </div>
                )}

                {/* 4. Materials List */}
                {loadingTab.resources && effectiveMaterials.length === 0 ? (
                  <div className="space-y-2 skeleton-wave">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="bg-white rounded-2xl border border-slate-200/80 p-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 flex-1">
                          <div className="w-10 h-10 rounded-xl bg-slate-100 shrink-0" />
                          <div className="space-y-2 flex-1">
                            <div className="h-3.5 w-48 bg-slate-200 rounded" />
                            <div className="h-2.5 w-24 bg-slate-100 rounded" />
                          </div>
                        </div>
                        <div className="h-8 w-16 bg-slate-100 rounded-lg shrink-0" />
                      </div>
                    ))}
                  </div>
                ) : tabErrors.resources && effectiveMaterials.length === 0 ? (
                  <div className="bg-amber-50/70 p-6 rounded-2xl border border-amber-200/80 text-center space-y-2">
                    <WifiOff size={20} className="text-amber-600 mx-auto" />
                    <p className="text-xs font-semibold text-slate-800">{tabErrors.resources}</p>
                    <button
                      type="button"
                      onClick={() => loadTabData("resources", true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw size={12} /> Retry
                    </button>
                  </div>
                ) : filteredMaterialsList.length === 0 ? (
                  <div className="bg-white p-8 rounded-2xl border border-slate-200/80 text-center shadow-2xs">
                    <div className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center text-slate-400 mx-auto mb-2 border border-slate-100">
                      <BookOpen size={18} />
                    </div>
                    <p className="text-xs font-semibold text-slate-700">No materials found</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {resourceSearch ? "Try searching with different keywords" : "No materials available."}
                    </p>
                    {resourceSearch && (
                      <button
                        onClick={() => { setResourceSearch(""); setResourceTypeFilter("all"); }}
                        className="mt-2 text-xs font-semibold text-blue-600 hover:text-blue-700"
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredMaterialsList.map((item: any) => {
                      const config = getMaterialTypeConfig(item.type);
                      const { Icon } = config;
                      const dateFormatted = formatMaterialDate(item.created_at);

                      return (
                        <div
                          key={item.id}
                          className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/80 hover:border-blue-300 p-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-3 transition-all shadow-2xs hover:shadow-xs group"
                        >
                          {/* Left: Icon Box + Title & Subtitle with Date */}
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl shrink-0 flex items-center justify-center border transition-transform group-hover:scale-105 ${config.iconCls}`}>
                              <Icon size={18} />
                            </div>

                            <div className="min-w-0 flex-1">
                              <h4 className="text-xs sm:text-sm font-semibold text-slate-900 truncate leading-snug group-hover:text-blue-600 transition-colors">
                                {item.title}
                              </h4>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 font-normal leading-none flex-wrap">
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide border leading-none ${config.badgeCls}`}>
                                  {config.label}
                                </span>
                                {dateFormatted && (
                                  <>
                                    <span className="text-slate-300">•</span>
                                    <span className="text-slate-500">{dateFormatted}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Right: Solid Blue Open Button */}
                          <button
                            onClick={() => handleOpenMaterial(item)}
                            className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-3.5 py-1.5 font-medium text-xs flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 shrink-0 cursor-pointer"
                          >
                            <ExternalLink size={13} className="stroke-[2.2]" />
                            <span>Open</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : activeTab === 'syllabus' ? (
              <div className="space-y-2.5">
                {filteredModules.length === 0 ? (
                  <div className="bg-white p-10 rounded-2xl border border-slate-200/70 text-center">
                    <div className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center text-slate-300 mx-auto mb-2">
                      <BookOpen size={20} />
                    </div>
                    <h3 className="text-xs font-bold text-slate-900 mb-1">No Classes Found</h3>
                    <p className="text-[11px] text-slate-500 max-w-xs mx-auto">No modules available yet.</p>
                  </div>
                ) : filteredModules.sort((a: any, b: any) => a.order_index - b.order_index).map((module: any, mIdx: number) => (
                  <ModuleItem
                    key={module.id}
                    module={module}
                    mIdx={mIdx}
                    isExpanded={expandedModules.includes(module.id)}
                    toggleModule={toggleModule}
                    progress={calculateModuleProgress(module)}
                    userProgress={userProgress}
                    currentSchedules={currentSchedules}
                    now={now}
                    formatTime={formatTime}
                    isUpdating={isUpdating}
                    toggleLessonCompletion={toggleLessonCompletion}
                    openLesson={openLesson}
                    availableBatches={availableBatches}
                    chapters={chapters}
                    nextLockedLessonId={nextLockedLessonId}
                    activeNextLessonId={nextUpLesson?.id}
                    lazyMode={lazyMode}
                    isModuleLoaded={!!loadedModules[module.id]}
                    isLoadingModule={!!loadingModules[module.id]}
                    moduleError={moduleErrors[module.id]}
                    onRetryModule={() => loadUnitChapters(module.id, true)}
                    lessonsByChapter={lessonsByChapter}
                    loadingChapters={loadingChapters}
                    chapterErrors={chapterErrors}
                    onExpandChapter={(chapterId: string) => loadChapterLessons(chapterId)}
                    onRetryChapter={(chapterId: string) => loadChapterLessons(chapterId, true)}
                    activeScheduleTarget={activeScheduleTarget}
                  />
                ))}
              </div>
            ) : (
              /* Series View */
              loadingTab.series && allLessons.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 skeleton-wave">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className="w-6 h-6 rounded-full bg-slate-200 shrink-0" />
                      <div className="flex-1 h-14 bg-slate-100 rounded-xl" />
                    </div>
                  ))}
                </div>
              ) : tabErrors.series && allLessons.length === 0 ? (
                <div className="bg-amber-50/70 p-6 rounded-2xl border border-amber-200/80 text-center space-y-2">
                  <WifiOff size={20} className="text-amber-600 mx-auto" />
                  <p className="text-xs font-semibold text-slate-800">{tabErrors.series}</p>
                  <button
                    type="button"
                    onClick={() => loadTabData("series", true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw size={12} /> Retry
                  </button>
                </div>
              ) : (
              <SeriesView
                allLessons={allLessons}
                userProgress={userProgress}
                currentSchedules={currentSchedules}
                now={now}
                formatTime={formatTime}
                isUpdating={isUpdating}
                toggleLessonCompletion={toggleLessonCompletion}
                openLesson={openLesson}
                nextLockedLessonId={nextLockedLessonId}
                displayModules={displayModules}
                activeNextLessonId={nextUpLesson?.id}
              />
              )
            )}
          </div>
        </div>

        {/* Right Side: 3 cols (reduced width) - Aligned at top alongside Banner */}
        <div className="lg:col-span-3 space-y-2.5">
          {/* Card 1: Your Progress */}
          <div className="bg-white rounded-xl border border-slate-200/80 p-3 shadow-2xs space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-800 tracking-tight">Your Progress</h3>

            <div className="flex items-center gap-3">
              {/* Radial gauge */}
              <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    className="text-slate-100"
                    strokeWidth="8"
                    stroke="currentColor"
                    fill="transparent"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    className="text-blue-500 transition-all duration-700 ease-out"
                    strokeWidth="8"
                    strokeDasharray={251.2}
                    strokeDashoffset={251.2 - (251.2 * totalProgress) / 100}
                    strokeLinecap="round"
                    stroke="currentColor"
                    fill="transparent"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-sm font-semibold text-slate-800">{totalProgress}%</span>
                </div>
              </div>

              {/* Metric lines */}
              <div className="space-y-1.5 min-w-0 flex-1 text-[11px]">
                <div className="flex items-start gap-1.5 text-slate-600">
                  <BookOpen size={12} className="text-sky-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-700 text-xs leading-none">
                      {completedClasses.length} / {classLessons.length || totalLessonsCount}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Lessons Completed</p>
                  </div>
                </div>

                <div className="flex items-start gap-1.5 text-slate-600">
                  <Layers size={12} className="text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-700 text-xs leading-none">
                      {completedModulesCount} / {batchModules.length || 5}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Modules Completed</p>
                  </div>
                </div>

                <div className="flex items-start gap-1.5 text-slate-600">
                  <FileText size={12} className="text-indigo-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-700 text-xs leading-none">
                      {completedAssignmentsCount} / {assignmentsCount || 10}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Assignments Done</p>
                  </div>
                </div>
              </div>
            </div>

              <button
                type="button"
                onClick={handleContinueLearning}
                className="btn-app-primary w-full flex items-center justify-center gap-1.5 text-xs cursor-pointer"
              >
                <span>Continue learning</span>
                <ChevronRight size={14} />
              </button>
          </div>

          {/* Card 2: Course Information */}
          <div className="hidden lg:block bg-white rounded-xl border border-slate-200/80 p-3 shadow-2xs space-y-2">
            <h3 className="text-xs font-semibold text-slate-800 tracking-tight">Course Information</h3>

            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-md bg-sky-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Clock size={13} />
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-slate-400">Duration</p>
                  <p className="font-medium text-slate-700 text-xs leading-tight">{courseDuration}</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-md bg-sky-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Layers size={13} />
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-slate-400">Total Modules</p>
                  <p className="font-medium text-slate-700 text-xs leading-tight">{batchModules.length} Modules</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-md bg-sky-50 text-blue-600 flex items-center justify-center shrink-0">
                  <BookOpen size={13} />
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-slate-400">Total Lessons</p>
                  <p className="font-medium text-slate-700 text-xs leading-tight">{totalLessonsCount} Lessons</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-md bg-sky-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Monitor size={13} />
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-slate-400">Mode</p>
                  <p className="font-medium text-slate-700 text-xs leading-tight">{courseMode}</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-md bg-sky-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Award size={13} />
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-slate-400">Certificate</p>
                  <p className="font-medium text-slate-700 text-xs leading-tight">On Completion</p>
                </div>
              </div>
            </div>
          </div>

          {/* Card 3: Quick Links */}
          <div className="bg-white rounded-xl border border-slate-200/80 p-3 shadow-2xs space-y-1.5">
            <h3 className="text-xs font-semibold text-slate-800 tracking-tight mb-1.5">Quick Links</h3>

            <div className="space-y-0.5 text-xs">
              {/* 1. Download Syllabus */}
              <button
                type="button"
                onClick={() => {
                  window.open(`/api/pdf/syllabus?courseId=${courseId || courseInfo?.id || ''}`, '_blank');
                }}
                className="w-full flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-slate-50 transition-colors text-slate-700 font-medium text-xs hover:text-blue-600 group cursor-pointer text-left"
                title="View & Download official course syllabus PDF"
              >
                <div className="flex items-center gap-2">
                  <Download size={14} className="text-slate-400 group-hover:text-blue-600 shrink-0" />
                  <span>Download Syllabus (PDF)</span>
                </div>
                <ChevronRight size={13} className="text-slate-300 group-hover:text-blue-600" />
              </button>

              {/* 2. Ask a Doubt */}
              <button
                type="button"
                onClick={() => setShowDoubtModal(true)}
                className="w-full flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-slate-50 transition-colors text-slate-700 font-medium text-xs hover:text-blue-600 group cursor-pointer text-left"
                title="Ask a doubt to your faculty on WhatsApp"
              >
                <div className="flex items-center gap-2">
                  <HelpCircle size={14} className="text-slate-400 group-hover:text-blue-600 shrink-0" />
                  <span>Ask a Doubt</span>
                </div>
                <ChevronRight size={13} className="text-slate-300 group-hover:text-blue-600" />
              </button>

              {/* 3. Join Discussion */}
              <button
                type="button"
                onClick={() => setShowDiscussionModal(true)}
                className="w-full flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-slate-50 transition-colors text-slate-700 font-medium text-xs hover:text-blue-600 group cursor-pointer text-left"
                title="Join official batch discussion group"
              >
                <div className="flex items-center gap-2">
                  <Users size={14} className="text-slate-400 group-hover:text-blue-600 shrink-0" />
                  <span>Join Discussion</span>
                </div>
                <ChevronRight size={13} className="text-slate-300 group-hover:text-blue-600" />
              </button>

              {/* 4. View Announcements */}
              <Link
                href="/notifications"
                className="flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-slate-50 transition-colors text-slate-700 font-medium text-xs hover:text-blue-600 group"
                title="View official institute notices & announcements"
              >
                <div className="flex items-center gap-2">
                  <Bell size={14} className="text-slate-400 group-hover:text-blue-600 shrink-0" />
                  <span>View Announcements</span>
                </div>
                <ChevronRight size={13} className="text-slate-300 group-hover:text-blue-600" />
              </Link>
            </div>
          </div>

          {/* Card 4: Quote Card */}
          <div
            className="hidden lg:block rounded-[14px] border p-4 text-xs space-y-1.5"
            style={{
              backgroundColor: "var(--surface-2)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          >
            <div className="flex items-start gap-2">
              <span className="text-xl font-serif leading-none select-none" style={{ color: "var(--primary)" }}>“</span>
              <p className="font-medium leading-snug italic text-xs" style={{ color: "var(--text)" }}>
                Practice is the bridge between learning and success.
              </p>
            </div>
            <p className="text-xs font-semibold text-right" style={{ color: "var(--text-muted)" }}>
              — Vision Learn
            </p>
          </div>
        </div>
      </div>

      {/* Note / Code Viewer Modal */}
      {viewingNote && (
        <NoteViewer
          item={viewingNote}
          onClose={() => setViewingNote(null)}
        />
      )}

      {/* Ask a Doubt Modal */}
      {showDoubtModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[100] flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                  <HelpCircle size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Ask a Doubt</h3>
                  <p className="text-[11px] text-slate-500">Connect with your mentor / faculty</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDoubtModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4">
              {/* Course & Batch Badge */}
              <div className="p-2.5 rounded-xl bg-blue-50/60 border border-blue-100 flex items-center justify-between text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-blue-600 block leading-tight">Enrolled Course</span>
                  <span className="font-semibold text-slate-800">{courseInfo?.title || "My Course"}</span>
                </div>
                {activeBatch && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white text-blue-700 border border-blue-200">
                    {activeBatch}
                  </span>
                )}
              </div>

              {/* Topic Select */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Select Topic / Lesson</label>
                <select
                  value={doubtTopic}
                  onChange={(e) => setDoubtTopic(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="General Course Doubt">General Course Doubt</option>
                  {(displayModules || []).map((m: any, mIdx: number) => (
                    <optgroup key={m.id || mIdx} label={`Module: ${m.title}`}>
                      <option value={`Module: ${m.title}`}>Module: {m.title}</option>
                      {(m.lessons || []).map((l: any) => (
                        <option key={l.id} value={`Lesson: ${l.title}`}>
                          &nbsp;&nbsp;↳ {l.title}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              {/* Question Text */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Your Question or Doubt</label>
                <textarea
                  rows={3}
                  value={doubtQuestion}
                  onChange={(e) => setDoubtQuestion(e.target.value)}
                  placeholder="Apna doubt yahan type karein (e.g. Which concept, code error, or specific confusion)..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:border-blue-500 resize-none placeholder:text-slate-400"
                />
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-1">
                <a
                  href={`https://wa.me/918103170595?text=${encodeURIComponent(
                    `Hello Sir,\nI am a student of Vision Computer Institute.\n\n*Course:* ${courseInfo?.title || "My Course"}\n*Batch:* ${activeBatch || "Batch"}\n*Topic:* ${doubtTopic || "General Doubt"}\n*My Question:* ${doubtQuestion.trim() || "I have a question regarding this topic."}\n\nPlease help me when free. Thank you!`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-98 transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <MessageCircle size={15} />
                  <span>Ask Faculty on WhatsApp (+91 81031 70595)</span>
                </a>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href="tel:+918103170595"
                    className="py-2 px-3 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Phone size={13} className="text-slate-500" />
                    <span>Call Helpline</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowDoubtModal(false)}
                    className="py-2 px-3 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Join Discussion Modal */}
      {showDiscussionModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[100] flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center">
                  <Users size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Batch Discussion Community</h3>
                  <p className="text-[11px] text-slate-500">Connect with your batchmates & mentor</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDiscussionModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-200/70 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4">
              {/* Batch Card */}
              <div className="p-3 rounded-xl bg-purple-50/60 border border-purple-100 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-purple-600 tracking-wider">Your Active Batch</span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white text-purple-700 border border-purple-200">
                    Official Group
                  </span>
                </div>
                <h4 className="font-bold text-slate-800 text-sm">
                  {activeBatch || "Vision DCA Prime - 2026-27"}
                </h4>
                {batchTiming && (
                  <p className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Clock size={11} className="text-slate-400" />
                    <span>Class Timing: {batchTiming}</span>
                  </p>
                )}
              </div>

              {/* Highlights */}
              <div className="space-y-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                <p className="font-semibold text-slate-800 text-[11px] uppercase tracking-wider">Group Benefits:</p>
                <div className="flex items-start gap-2">
                  <span className="text-purple-600 font-bold">•</span>
                  <span>Share homework solutions and practical code snippets.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-purple-600 font-bold">•</span>
                  <span>Get real-time announcements directly from your batch teacher.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-purple-600 font-bold">•</span>
                  <span>Discuss test questions and project assignments with peers.</span>
                </div>
              </div>

              {/* Action Button */}
              <div className="space-y-2 pt-1">
                <a
                  href={`https://wa.me/918103170595?text=${encodeURIComponent(
                    `Hello Vision Computer Institute,\n\nPlease add me to the official WhatsApp Discussion Group for my batch:\n*Batch:* ${activeBatch || "My Batch"}\n*Course:* ${courseInfo?.title || "My Course"}\n*Student ID:* ${studentId || ""}\n\nThank you!`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-98 transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <MessageCircle size={15} />
                  <span>Join Batch WhatsApp Group</span>
                </a>

                <button
                  type="button"
                  onClick={() => setShowDiscussionModal(false)}
                  className="w-full py-2 px-3 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lesson Viewer Modal */}
      {activeLesson && (
        <LessonViewer
          lesson={activeLesson}
          isFullScreen={isFullScreen}
          onClose={() => {
            if (activeLesson) {
              setLastClosedLessonId(activeLesson.id);
            }
            setActiveLesson(null);
            setIsFullScreen(false);
            // Reconstruct search parameters without lessonId to clean URL via vanilla history API
            const params = new URLSearchParams(window.location.search);
            params.delete("lessonId");
            const queryStr = params.toString();
            const newUrl = `${window.location.pathname}${queryStr ? '?' + queryStr : ''}`;
            window.history.replaceState(null, "", newUrl);
          }}
          userProgress={userProgress}
          toggleCompletion={toggleLessonCompletion}
          initialTests={initialTests}
          initialMaterials={initialMaterials}
          currentSchedules={currentSchedules}
          now={now}
          studentId={studentId}
          isLoadingContent={loadingActiveLesson}
          contentError={lessonLoadError}
          onRetryLoad={() => activeLesson && loadFullLessonContent(activeLesson, true)}
        />
      )}
    </div>
  );
}

function SeriesView({
  allLessons,
  userProgress,
  currentSchedules,
  now,
  formatTime,
  isUpdating,
  toggleLessonCompletion,
  openLesson,
  nextLockedLessonId,
  displayModules,
  activeNextLessonId
}: any) {
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('oldest');

  const enrichedLessons = useMemo(() => {
    return allLessons.map((lesson: any) => {
      const schedule = getLatestScheduleForLesson(currentSchedules, lesson);
      let schedDate: Date | null = null;
      let isTimeReached = false;
      if (schedule) {
        schedDate = new Date(schedule.date);
        const [sh, sm] = (schedule.start_time || '00:00').split(':');
        schedDate.setHours(parseInt(sh), parseInt(sm), 0);
        isTimeReached = now >= schedDate;
      }
      const isLocked = !schedule || !isTimeReached;
      const isCompleted = userProgress.includes(lesson.id);
      const mod = displayModules.find((m: any) => (m.lessons || []).some((l: any) => l.id === lesson.id));
      return { lesson, schedule, schedDate, isLocked, isCompleted, moduleName: mod?.title || '' };
    });
  }, [allLessons, currentSchedules, now, userProgress, displayModules]);

  const sortedLessons = useMemo(() => {
    // 1. Assign chronological session numbers (1 ... N from oldest to newest)
    const chronological = [...enrichedLessons]
      .filter((e: any) => e.schedule)
      .sort((a: any, b: any) => {
        if (a.schedDate && b.schedDate) {
          const diff = a.schedDate.getTime() - b.schedDate.getTime();
          if (diff !== 0) return diff;
        }
        return (a.lesson.order_index ?? 0) - (b.lesson.order_index ?? 0);
      })
      .map((item: any, idx: number) => ({
        ...item,
        sessionNumber: idx + 1,
      }));

    if (sortOrder === 'oldest') {
      return chronological;
    }

    // Default: Newest first (the last scheduled content appears first at the top)
    return [...chronological].sort((a: any, b: any) => {
      if (a.schedDate && b.schedDate) {
        const diff = b.schedDate.getTime() - a.schedDate.getTime();
        if (diff !== 0) return diff;
      }
      return (b.lesson.order_index ?? 0) - (a.lesson.order_index ?? 0);
    });
  }, [enrichedLessons, sortOrder]);

  const completedCount = sortedLessons.filter((e: any) => e.isCompleted).length;
  const progressPct = sortedLessons.length > 0 ? Math.round((completedCount / sortedLessons.length) * 100) : 0;

  if (sortedLessons.length === 0) {
    return (
      <div className="bg-white p-20 rounded-[3rem] border border-slate-100 text-center">
        <div className="w-20 h-20 bg-slate-50 rounded-3xl flex items-center justify-center text-slate-200 mx-auto mb-6">
          <ListOrdered size={40} />
        </div>
        <h3 className="text-xl font-black text-slate-900 mb-2">No Series Found</h3>
        <p className="text-slate-500 font-medium">No classes have been scheduled yet.</p>
      </div>
    );
  }

  let lastDateStr = '';
  let sessionCounter = 0;

  return (
    <div className="space-y-3">
      {/* Timeline Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs sm:text-sm font-bold text-slate-800 whitespace-nowrap">
            Timeline Sessions
          </span>
          <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">
            • {sortedLessons.length} classes
          </span>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSortOrder(prev => prev === 'newest' ? 'oldest' : 'newest')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-100 transition-all cursor-pointer whitespace-nowrap shrink-0"
            title="Toggle sort order"
          >
            <ArrowUpDown size={11} className="shrink-0" />
            <span>{sortOrder === 'newest' ? 'Newest First' : 'Oldest First'}</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0">
              {completedCount}/{sortedLessons.length} ({progressPct}%)
            </span>
          </div>
        </div>
      </div>

      {/* Timeline */}
      <div className="relative pl-7 sm:pl-8">
        {/* Vertical line */}
        <div className="absolute left-[9px] sm:left-[11px] top-2 bottom-6 w-[2px] bg-slate-200 rounded-full" />

        <div className="space-y-1.5">
          {sortedLessons.map((entry: any, index: number) => {
            const { lesson, schedule, schedDate, isLocked, isCompleted, moduleName } = entry;
            const lessonType = (lesson.lesson_type || lesson.type || 'video').toLowerCase();
            const isNextLocked = lesson.id === nextLockedLessonId;
            const isCurrentNext = !isCompleted && !isLocked && (lesson.id === activeNextLessonId);
            const isInProgress = isCurrentNext;
            const isToday = schedDate ? schedDate.toDateString() === now.toDateString() : false;
            const isFuture = schedDate ? schedDate > now : false;

            const sessionNumber = entry.sessionNumber ?? (index + 1);

            let TypeIcon: any = PlayCircle;
            let accentVar = "var(--primary)";

            if (lessonType === 'notes' || lessonType === 'article') {
              TypeIcon = BookOpen; accentVar = "var(--success)";
            } else if (lessonType === 'document') {
              TypeIcon = FileText; accentVar = "var(--danger)";
            } else if (lessonType === 'mcq') {
              TypeIcon = HelpCircle; accentVar = "var(--accent-indigo)";
            } else if (lessonType === 'assignment') {
              TypeIcon = Award; accentVar = "var(--warning)";
            } else if (lessonType === 'project') {
              TypeIcon = FolderCode; accentVar = "var(--accent-indigo)";
            }

            let dotStyle: React.CSSProperties = {
              backgroundColor: "var(--surface-2)",
              borderColor: "var(--border)",
              color: "var(--text-muted)",
            };
            if (isCompleted) {
              dotStyle = { backgroundColor: "var(--success)", borderColor: "var(--success)", color: "#FFFFFF" };
            } else if (isCurrentNext) {
              dotStyle = { backgroundColor: "var(--primary)", borderColor: "var(--primary)", color: "#FFFFFF" };
            } else if (isNextLocked) {
              dotStyle = {
                backgroundColor: "color-mix(in srgb, var(--primary) 14%, var(--surface))",
                borderColor: "var(--primary)",
                color: "var(--primary)",
              };
            }

            // Date separator (compact inline pill)
            const dateStr = schedDate?.toDateString() || '';
            let dateSeparator: React.ReactNode = null;
            if (dateStr !== lastDateStr) {
              lastDateStr = dateStr;
              const dateLabel = schedDate?.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) || '';
              dateSeparator = (
                <div className="mb-2 mt-3 first:mt-1">
                  <span
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-md border"
                    style={
                      isToday
                        ? { backgroundColor: "var(--primary)", color: "#FFFFFF", borderColor: "var(--primary)" }
                        : { backgroundColor: "var(--surface-2)", color: "var(--text-muted)", borderColor: "var(--border)" }
                    }
                  >
                    {isToday ? (
                      <>
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        Today
                      </>
                    ) : (
                      <>
                        <Calendar size={11} style={{ color: "var(--text-muted)" }} />
                        {dateLabel}
                      </>
                    )}
                  </span>
                </div>
              );
            }

            const cardStyle: React.CSSProperties = isCurrentNext
              ? {
                  backgroundColor: "color-mix(in srgb, var(--primary) 14%, var(--surface))",
                  borderColor: "color-mix(in srgb, var(--primary) 45%, transparent)",
                }
              : isCompleted
                ? {
                    backgroundColor: "var(--surface)",
                    borderColor: "color-mix(in srgb, var(--success) 32%, var(--border))",
                  }
                : isLocked
                  ? {
                      backgroundColor: "var(--surface-2)",
                      borderColor: "var(--border)",
                    }
                  : {
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                    };

            return (
              <div key={lesson.id}>
                {dateSeparator}
                <div className="relative flex items-center gap-3 mb-1.5 w-full">
                  {/* Timeline dot centered on rail */}
                  <div
                    className="absolute -left-[27px] sm:-left-[29px] top-1/2 -translate-y-1/2 w-5 h-5 rounded-full border flex items-center justify-center shrink-0"
                    style={dotStyle}
                  >
                    {isCompleted ? (
                      <Check size={11} strokeWidth={3} className="text-white" />
                    ) : isLocked && !isNextLocked ? (
                      <Lock size={9} style={{ color: "var(--text-muted)" }} />
                    ) : isNextLocked ? (
                      <Lock size={9} style={{ color: "var(--primary)" }} />
                    ) : isCurrentNext ? (
                      <Play size={9} className="fill-current text-white translate-x-[0.5px]" />
                    ) : (
                      <TypeIcon size={10} style={{ color: "var(--text-muted)" }} />
                    )}
                  </div>

                  {/* Card with strictly bounded width and min-w-0 */}
                  <div
                    onClick={() => !isLocked && openLesson(lesson)}
                    className={`flex-1 min-w-0 w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border transition-colors duration-150 ${
                      !isLocked ? 'cursor-pointer hover:border-[var(--primary)]' : 'cursor-default opacity-80'
                    }`}
                    style={cardStyle}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {/* Session # */}
                      <span
                        className="text-xs font-bold tabular-nums shrink-0 w-5 text-center"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {sessionNumber}
                      </span>

                      {/* Info */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h5
                            className={`text-xs sm:text-sm leading-snug line-clamp-2 break-words min-w-0 flex-1 ${
                              isCurrentNext ? 'font-bold' : 'font-semibold'
                            }`}
                            style={{ color: isLocked && !isNextLocked ? "var(--text-muted)" : "var(--text)" }}
                          >
                            {lesson.title}
                          </h5>
                          {isCurrentNext && (
                            <span
                              className="text-[11px] font-bold px-2 py-0.5 rounded border shrink-0"
                              style={{
                                backgroundColor: "color-mix(in srgb, var(--primary) 18%, transparent)",
                                color: "var(--primary)",
                                borderColor: "color-mix(in srgb, var(--primary) 35%, transparent)",
                              }}
                            >
                              Up Next
                            </span>
                          )}
                          {isNextLocked && (
                            <span
                              className="text-[11px] font-bold px-2 py-0.5 rounded border shrink-0"
                              style={{
                                backgroundColor: "color-mix(in srgb, var(--accent-indigo) 16%, transparent)",
                                color: "var(--accent-indigo)",
                                borderColor: "color-mix(in srgb, var(--accent-indigo) 32%, transparent)",
                              }}
                            >
                              Next
                            </span>
                          )}
                          {isToday && isInProgress && (
                            <span
                              className="text-[11px] font-bold px-2 py-0.5 rounded border shrink-0"
                              style={{
                                backgroundColor: "color-mix(in srgb, var(--warning) 16%, transparent)",
                                color: "var(--warning)",
                                borderColor: "color-mix(in srgb, var(--warning) 32%, transparent)",
                              }}
                            >
                              ● Today
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span
                            className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border shrink-0"
                            style={{
                              backgroundColor: `color-mix(in srgb, ${accentVar} 14%, transparent)`,
                              color: accentVar,
                              borderColor: `color-mix(in srgb, ${accentVar} 28%, transparent)`,
                            }}
                          >
                            {lessonType === 'notes' ? 'Notes' : lessonType === 'mcq' ? 'Quiz' : lessonType === 'assignment' ? 'Assignment' : lessonType === 'project' ? 'Project' : lessonType === 'document' ? 'Doc' : 'Video'}
                          </span>
                          {lesson.duration && (
                            <span className="text-xs font-medium shrink-0" style={{ color: "var(--text-muted)" }}>
                              {lesson.duration}m
                            </span>
                          )}
                          {schedule?.start_time && (
                            <span
                              className="text-xs font-medium px-1.5 py-0.5 rounded border flex items-center gap-1 shrink-0"
                              style={{
                                backgroundColor: "var(--surface-2)",
                                borderColor: "var(--border)",
                                color: "var(--text-muted)",
                              }}
                            >
                              <Clock size={10} />{formatTime(schedule.start_time)}
                            </span>
                          )}
                          {moduleName && (
                            <span className="text-xs font-medium truncate max-w-[140px] hidden sm:inline" style={{ color: "var(--text-muted)" }}>
                              {moduleName}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Action - Aligned in one consistent column */}
                    <div className="shrink-0 ml-2 w-[72px] flex justify-end items-center">
                      {isLocked && !isNextLocked ? (
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center border"
                          style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)", color: "var(--text-muted)" }}
                        >
                          <Lock size={13} />
                        </div>
                      ) : isNextLocked ? (
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center border"
                          style={{
                            backgroundColor: "color-mix(in srgb, var(--primary) 14%, transparent)",
                            borderColor: "color-mix(in srgb, var(--primary) 30%, transparent)",
                            color: "var(--primary)",
                          }}
                        >
                          <Lock size={13} />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openLesson(lesson);
                          }}
                          className="w-full min-h-[36px] py-1.5 text-center rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                          style={
                            isCurrentNext
                              ? {
                                  backgroundColor: "var(--primary)",
                                  color: "#FFFFFF",
                                }
                              : {
                                  backgroundColor: "var(--surface-2)",
                                  color: "var(--text)",
                                  border: "1px solid var(--border)",
                                }
                          }
                        >
                          {isCompleted ? 'Review' : 'Start'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* End cap */}
        <div className="-ml-7 sm:-ml-8 mt-3 flex items-center gap-2">
          <div
            className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
            style={{ backgroundColor: "var(--surface-2)", color: "var(--text-muted)" }}
          >
            <CheckCircle2 size={11} />
          </div>
          <p className="text-[9px] font-bold text-slate-300 uppercase tracking-wider">
            {sortOrder === 'newest' ? 'Beginning of Classes' : 'End of Classes'}
          </p>
        </div>
      </div>
    </div>
  );
}

function ModuleItem({
  module,
  mIdx,
  isExpanded,
  toggleModule,
  progress,
  userProgress,
  currentSchedules,
  now,
  formatTime,
  isUpdating,
  toggleLessonCompletion,
  openLesson,
  availableBatches,
  chapters,
  nextLockedLessonId,
  activeNextLessonId,
  lazyMode = false,
  isModuleLoaded = false,
  isLoadingModule = false,
  moduleError,
  onRetryModule,
  lessonsByChapter = {},
  loadingChapters = {},
  chapterErrors = {},
  onExpandChapter,
  onRetryChapter,
  activeScheduleTarget = null,
}: any) {
  const lessons = useMemo(() =>
    (module.lessons || []).sort((a: any, b: any) => a.order_index - b.order_index),
    [module.lessons]
  );

  const moduleChapters = useMemo(() => {
    const relevantChapters = [...(module.lms_chapters || [])].sort((a: any, b: any) => a.order_index - b.order_index);
    return relevantChapters
      .map((chapter: any) => ({
        ...chapter,
        lessons: lessons.filter((l: any) => l.chapter_id === chapter.id)
      }))
      .filter((chapter: any) => {
        if (!lazyMode) return chapter.lessons.length > 0;
        const isChapterLoaded = lessonsByChapter[chapter.id] !== undefined;
        if (!isChapterLoaded) {
          return (chapter.lesson_count ?? 0) > 0;
        }
        return chapter.lessons.length > 0;
      });
  }, [module.lms_chapters, lessons, lazyMode, lessonsByChapter]);

  const uncategorizedLessons = useMemo(() =>
    lessons.filter((l: any) => !l.chapter_id),
    [lessons]
  );

  const [expandedChapters, setExpandedChapters] = useState<string[]>(
    lazyMode ? [] : (moduleChapters.length > 0 ? [moduleChapters[0].id] : [])
  );

  const toggleChapter = (id: string) => {
    const isCurrentlyExpanded = expandedChapters.includes(id);
    setExpandedChapters(prev =>
      isCurrentlyExpanded ? prev.filter(c => c !== id) : [...prev, id]
    );
    if (!isCurrentlyExpanded && lazyMode && onExpandChapter) {
      onExpandChapter(id);
    }
  };

  const moduleColorStyles = [
    'bg-blue-600 text-white',
    'bg-purple-600 text-white',
    'bg-emerald-600 text-white',
    'bg-amber-500 text-white',
    'bg-rose-500 text-white',
    'bg-indigo-600 text-white',
  ];

  const totalInModule = useMemo(() => {
    if (Array.isArray(module.lesson_ids) && module.lesson_ids.length > 0) {
      return module.lesson_ids.length;
    }
    return lessons.length;
  }, [module.lesson_ids, lessons.length]);

  const completedInModule = useMemo(() => {
    if (Array.isArray(module.lesson_ids) && module.lesson_ids.length > 0) {
      return module.lesson_ids.filter((id: string) => userProgress.includes(id)).length;
    }
    return lessons.filter((l: any) => userProgress.includes(l.id)).length;
  }, [module.lesson_ids, lessons, userProgress]);

  const targetDate = activeScheduleTarget?.date || null;

  const isTodayModule = useMemo(() => {
    if (!targetDate) return false;
    if ((module.recent_schedule_refs || []).some((r: any) => r.date === targetDate)) {
      return true;
    }
    return lessons.some((l: any) => getLatestScheduleForLesson(currentSchedules, l)?.date === targetDate);
  }, [module.recent_schedule_refs, lessons, currentSchedules, targetDate]);

  return (
    <div
      className={`bg-white rounded-2xl border transition-all duration-200 overflow-hidden ${
        isTodayModule
          ? 'active-yellow-pulse shadow-sm'
          : isExpanded
          ? 'border-slate-200/90 shadow-sm'
          : 'border-slate-200/80 shadow-2xs hover:border-blue-300/80'
      }`}
    >
      <button
        type="button"
        onClick={() => toggleModule(module.id)}
        className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between text-left group cursor-pointer hover:bg-[var(--surface-2)] transition-colors duration-150 touch-manipulation"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold text-sm shrink-0 shadow-xs transition-transform duration-150 group-hover:scale-105 ${moduleColorStyles[mIdx % moduleColorStyles.length]
            }`}>
            {mIdx + 1}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2 group-hover:text-blue-600 transition-colors">
              {module.title?.toLowerCase().startsWith("module") ? module.title : `Module ${mIdx + 1}: ${module.title}`}
            </h3>
            <p className="text-xs text-slate-600 font-normal mt-0.5 line-clamp-1">
              {completedInModule}/{totalInModule} lessons • {Math.round(progress)}% complete
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 ml-3">
          <div className="hidden sm:flex items-center gap-2">
            <div className="w-20 h-2 bg-slate-100 rounded-full overflow-hidden inline-block">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
          <div className={`w-7 h-7 rounded-md flex items-center justify-center transition-all duration-150 shrink-0 ${isExpanded ? 'text-blue-600 rotate-180' : 'text-slate-500 group-hover:text-blue-600'
            }`}>
            <ChevronDown size={18} />
          </div>
        </div>
      </button>

      <div className={`overflow-hidden transition-all duration-200 ${isExpanded ? 'max-h-[5000px] opacity-100 pb-3' : 'max-h-0 opacity-0'}`}>
        <div className="mx-4 h-[1px] bg-slate-100 mb-2.5" />
        <div className="px-3 sm:px-4 space-y-2">
          {/* Unit Loading Skeleton (Left-to-Right Shimmer) */}
          {lazyMode && isLoadingModule && moduleChapters.length === 0 && uncategorizedLessons.length === 0 && (
            <div className="space-y-2 py-1 skeleton-wave" aria-label="Loading chapters">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-11 rounded-xl bg-white border border-slate-200/70 px-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-4 h-4 rounded bg-slate-200" />
                    <div className="h-3.5 w-40 sm:w-56 rounded bg-slate-200" />
                  </div>
                  <div className="h-3 w-14 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          )}

          {/* Unit Offline / Fetch Error State */}
          {lazyMode && moduleError && moduleChapters.length === 0 && uncategorizedLessons.length === 0 && !isLoadingModule && (
            <div className="p-4 rounded-xl border border-amber-200/80 bg-amber-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 text-xs text-slate-700">
                <WifiOff size={16} className="text-amber-600 shrink-0" />
                <span>{moduleError}</span>
              </div>
              {onRetryModule && (
                <button
                  type="button"
                  onClick={onRetryModule}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  <RotateCcw size={12} /> Retry
                </button>
              )}
            </div>
          )}

          {/* Empty state after unit finished loading */}
          {lazyMode && isModuleLoaded && !isLoadingModule && !moduleError && moduleChapters.length === 0 && uncategorizedLessons.length === 0 && (
            <p className="text-xs text-slate-500 text-center py-3">No chapters found in this unit.</p>
          )}

          {/* Categorized Chapters */}
          {moduleChapters.map((chapter: any, cIdx: number) => {
            const isChapterExpanded = expandedChapters.includes(chapter.id);
            const isLoadingChapter = !!loadingChapters[chapter.id];
            const chapterErr = chapterErrors[chapter.id];
            const chapterCount =
              lessonsByChapter[chapter.id] !== undefined
                ? chapter.lessons.length
                : (chapter.lessons.length > 0 ? chapter.lessons.length : (chapter.lesson_count || 0));
            const isTodayChapter = Boolean(
              targetDate &&
              ((chapter.recent_schedule_refs || []).some((r: any) => r.date === targetDate) ||
                (module.recent_schedule_refs || []).some((r: any) => r.chapter_id === chapter.id && r.date === targetDate) ||
                chapter.lessons.some((l: any) => getLatestScheduleForLesson(currentSchedules, l)?.date === targetDate))
            );

            return (
            <div key={chapter.id} className="space-y-1.5">
              <button
                type="button"
                onClick={() => toggleChapter(chapter.id)}
                className={`w-full min-h-[44px] flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl transition-all duration-150 border group/chapter cursor-pointer touch-manipulation ${
                  isTodayChapter
                    ? 'active-yellow-pulse'
                    : 'bg-slate-50/80 hover:bg-slate-100/80 hover:border-blue-300/70 border-slate-200/60'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className={`transition-transform duration-150 text-slate-500 group-hover/chapter:text-slate-700 ${isChapterExpanded ? 'rotate-180' : ''}`}>
                    <ChevronDown size={15} />
                  </div>
                  <BookOpen size={15} className="text-blue-600 shrink-0" />
                  <h4 className="text-xs sm:text-sm font-bold text-slate-800 leading-snug line-clamp-2 text-left">{chapter.title}</h4>
                </div>
                <div className="flex items-center gap-1 shrink-0 text-slate-600 text-xs font-medium">
                  <span>{pluralize(chapterCount, "lesson")}</span>
                </div>
              </button>

              {isChapterExpanded && (
                <div className="pl-1 sm:pl-2 space-y-1.5">
                  {lazyMode && isLoadingChapter && chapter.lessons.length === 0 ? (
                    <div className="space-y-1.5 py-1 skeleton-wave" aria-label="Loading topics">
                      {[1, 2].map((i) => (
                        <div key={i} className="h-14 rounded-xl bg-white border border-slate-200/70 px-3 flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-slate-200" />
                            <div className="space-y-1.5">
                              <div className="h-3 w-36 sm:w-52 rounded bg-slate-200" />
                              <div className="h-2.5 w-20 rounded bg-slate-100" />
                            </div>
                          </div>
                          <div className="h-6 w-14 rounded-lg bg-slate-100" />
                        </div>
                      ))}
                    </div>
                  ) : lazyMode && chapterErr && chapter.lessons.length === 0 ? (
                    <div className="p-3 rounded-xl border border-amber-200/80 bg-amber-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-slate-700">
                        <WifiOff size={14} className="text-amber-600 shrink-0" />
                        <span>{chapterErr}</span>
                      </div>
                      {onRetryChapter && (
                        <button
                          type="button"
                          onClick={() => onRetryChapter(chapter.id)}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                        >
                          <RotateCcw size={11} /> Retry
                        </button>
                      )}
                    </div>
                  ) : chapter.lessons.length === 0 ? (
                    <p className="text-[11px] text-slate-500 px-3 py-2">No topics scheduled for your batch in this chapter yet.</p>
                  ) : (() => {
                    let classCounter = 0;
                    const sortedLessons = [...chapter.lessons].sort((a: any, b: any) => a.order_index - b.order_index).map((l: any) => {
                      const lessonType = (l.lesson_type || l.type || 'video').toLowerCase();
                      const isClass = lessonType === 'video' || lessonType === 'notes';
                      if (isClass) {
                        classCounter++;
                        return { ...l, classIndex: classCounter };
                      }
                      return l;
                    });
                    return sortedLessons.map((lesson: any, lIdx: number) => (
                      <LessonItem
                        key={lesson.id}
                        lIdx={lIdx}
                        mIdx={mIdx}
                        lesson={lesson}
                        moduleTitle={module.title}
                        userProgress={userProgress}
                        currentSchedules={currentSchedules}
                        now={now}
                        formatTime={formatTime}
                        isUpdating={isUpdating}
                        toggleLessonCompletion={toggleLessonCompletion}
                        openLesson={openLesson}
                        availableBatches={availableBatches}
                        isNextLocked={lesson.id === nextLockedLessonId}
                        activeNextLessonId={activeNextLessonId}
                        activeScheduleTarget={activeScheduleTarget}
                      />
                    ));
                  })()}
                </div>
              )}
            </div>
            );
          })}

          {/* Uncategorized Lessons */}
          {uncategorizedLessons.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 px-2 pt-1">
                <div className="h-[1px] flex-1 bg-slate-100" />
                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Uncategorized Classes</h4>
                <div className="h-[1px] flex-1 bg-slate-100" />
              </div>
              <div className="pl-1 sm:pl-2 space-y-1.5">
                {(() => {
                  let classCounter = 0;
                  const sortedLessons = [...uncategorizedLessons].sort((a: any, b: any) => a.order_index - b.order_index).map((l: any) => {
                    const lessonType = (l.lesson_type || l.type || 'video').toLowerCase();
                    const isClass = lessonType === 'video' || lessonType === 'notes';
                    if (isClass) {
                      classCounter++;
                      return { ...l, classIndex: classCounter };
                    }
                    return l;
                  });
                  return sortedLessons.map((lesson: any, lIdx: number) => (
                    <LessonItem
                      key={lesson.id}
                      lIdx={lIdx}
                      mIdx={mIdx}
                      lesson={lesson}
                      moduleTitle={module.title}
                      userProgress={userProgress}
                      currentSchedules={currentSchedules}
                      now={now}
                      formatTime={formatTime}
                      isUpdating={isUpdating}
                      toggleLessonCompletion={toggleLessonCompletion}
                      openLesson={openLesson}
                      availableBatches={availableBatches}
                      isNextLocked={lesson.id === nextLockedLessonId}
                      activeNextLessonId={activeNextLessonId}
                      activeScheduleTarget={activeScheduleTarget}
                    />
                  ));
                })()}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function LessonItem({
  lesson,
  moduleTitle,
  userProgress,
  currentSchedules,
  now,
  formatTime,
  isUpdating,
  toggleLessonCompletion,
  openLesson,
  lIdx,
  mIdx,
  availableBatches,
  isNextLocked = false,
  activeNextLessonId,
  activeScheduleTarget = null,
}: any) {
  const isCompleted = userProgress.includes(lesson.id);
  const schedule = getLatestScheduleForLesson(currentSchedules, lesson);

  let isScheduled = false;
  let isTimeReached = false;

  if (schedule) {
    isScheduled = true;
    const schedDate = new Date(schedule.date);
    const schedTime = schedule.start_time || "00:00";
    const [sh, sm] = schedTime.split(':');
    schedDate.setHours(parseInt(sh), parseInt(sm), 0);
    isTimeReached = now >= schedDate;
  }

  const isLocked = !isScheduled || !isTimeReached;
  const isTodayLesson = Boolean(
    activeScheduleTarget?.date && schedule?.date && schedule.date === activeScheduleTarget.date
  );
  const isCurrentNext = !isCompleted && !isLocked && (lesson.id === activeNextLessonId);
  const isInProgress = isCurrentNext;

  const modNum = typeof mIdx === 'number' ? mIdx + 1 : 1;
  const lessonNum = lesson.classIndex ? lesson.classIndex : lIdx + 1;
  const indexLabel = `${modNum}.${lessonNum}`;

  const lessonType = (lesson.lesson_type || lesson.type || 'video').toLowerCase();

  let typeColorClasses = 'bg-blue-50 text-blue-600 border border-blue-100';
  let TypeIcon = PlayCircle;

  if (lessonType === 'video') {
    TypeIcon = PlayCircle;
    typeColorClasses = isCompleted
      ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
      : 'bg-blue-50 text-blue-600 border border-blue-100';
  } else if (lessonType === 'notes' || lessonType === 'article') {
    TypeIcon = BookOpen;
    typeColorClasses = isCompleted
      ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
      : 'bg-emerald-50 text-emerald-600 border border-emerald-100';
  } else if (lessonType === 'assignment') {
    TypeIcon = Award;
    typeColorClasses = isCompleted
      ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
      : 'bg-amber-50 text-amber-600 border border-amber-100';
  } else if (lessonType === 'project') {
    TypeIcon = FolderCode;
    typeColorClasses = isCompleted
      ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
      : 'bg-indigo-50 text-indigo-600 border border-indigo-100';
  } else if (lessonType === 'mcq') {
    TypeIcon = HelpCircle;
    typeColorClasses = isCompleted
      ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
      : 'bg-purple-50 text-purple-600 border border-purple-100';
  } else if (lessonType === 'document') {
    TypeIcon = FileText;
    typeColorClasses = isCompleted
      ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
      : 'bg-rose-50 text-rose-600 border border-rose-100';
  }

  if (isLocked) {
    typeColorClasses = 'bg-slate-100 text-slate-400 border border-slate-200/60';
  } else if (isNextLocked) {
    typeColorClasses = 'bg-indigo-50 text-indigo-600 border border-indigo-200';
  }

  // Calculate lesson duration display (e.g. "10 min", "15 min", "12 min")
  const durationText = (() => {
    if (lesson.duration && lesson.duration !== '0') {
      return `${lesson.duration} min`;
    }
    if (lesson.duration_mins && lesson.duration_mins > 0) {
      return `${lesson.duration_mins} min`;
    }
    if (lesson.notes_content) {
      return `${calculateReadingStats(lesson.notes_content, { lessonType }).readingTime} min`;
    }
    return lessonType === 'video'
      ? '15 min'
      : lessonType === 'mcq'
        ? '10 min'
        : lessonType === 'assignment' || lessonType === 'project'
          ? '20 min'
          : '8 min';
  })();

  return (
    <div
      onClick={() => !isLocked && openLesson(lesson)}
      role={!isLocked ? "button" : undefined}
      tabIndex={!isLocked ? 0 : undefined}
      onKeyDown={(e) => {
        if (!isLocked && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          openLesson(lesson);
        }
      }}
      className={`min-h-[48px] flex items-center justify-between px-3 py-2.5 rounded-xl transition-colors duration-150 group border touch-manipulation ${
        isTodayLesson ? 'active-yellow-pulse' : ''
      } ${
        !isLocked ? 'cursor-pointer hover:bg-[var(--surface-2)]' : 'cursor-default opacity-85'
      }`}
      style={
        isTodayLesson
          ? undefined
          : isCurrentNext
          ? {
              backgroundColor: "color-mix(in srgb, var(--primary) 12%, var(--surface))",
              borderColor: "color-mix(in srgb, var(--primary) 42%, transparent)",
            }
          : {
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }
      }
    >
      {/* Left side: Status Icon, File Icon, Index, Title */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {/* Status circle */}
        {isCompleted ? (
          <CheckCircle2 size={17} style={{ color: "var(--success)" }} className="shrink-0" />
        ) : isCurrentNext ? (
          <PlayCircle size={17} style={{ color: "var(--primary)" }} className="shrink-0" />
        ) : isLocked && !isNextLocked ? (
          <Circle size={17} style={{ color: "var(--text-muted)" }} className="shrink-0" />
        ) : isNextLocked ? (
          <Lock size={16} style={{ color: "var(--primary)" }} className="shrink-0" />
        ) : (
          <Circle size={17} style={{ color: "var(--text-muted)" }} className="shrink-0" />
        )}

        {/* Small document icon */}
        <FileText size={14} style={{ color: "var(--text-muted)" }} className="shrink-0 hidden sm:block" />

        {/* Index e.g. 1.1, 2.1 */}
        <span className="text-xs font-semibold shrink-0 min-w-[24px] text-left" style={{ color: "var(--text-muted)" }}>
          {indexLabel}
        </span>

        {/* Title: full width, clean line-clamp-2 on mobile */}
        <span
          className={`text-sm min-w-0 line-clamp-2 leading-snug break-words ${
            isCurrentNext ? "font-bold" : "font-medium"
          }`}
          style={{ color: isLocked ? "var(--text-muted)" : "var(--text)" }}
        >
          {lesson.title}
        </span>
      </div>

      {/* Right side: Status Pill, Type Pill, Duration */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0 ml-2 sm:ml-3">
        {/* Status Pill */}
        {isCompleted ? (
          <span
            className="hidden sm:inline-block text-xs font-semibold px-2 py-0.5 rounded-md border shrink-0"
            style={{
              backgroundColor: "color-mix(in srgb, var(--success) 14%, transparent)",
              color: "var(--success)",
              borderColor: "color-mix(in srgb, var(--success) 30%, transparent)",
            }}
          >
            Completed
          </span>
        ) : isCurrentNext ? (
          <span
            className="hidden sm:inline-block text-xs font-bold px-2 py-0.5 rounded-md border shrink-0"
            style={{
              backgroundColor: "color-mix(in srgb, var(--primary) 18%, transparent)",
              color: "var(--primary)",
              borderColor: "color-mix(in srgb, var(--primary) 35%, transparent)",
            }}
          >
            Up Next
          </span>
        ) : isNextLocked ? (
          <span
            className="hidden sm:inline-block text-xs font-semibold px-2 py-0.5 rounded-md border shrink-0"
            style={{
              backgroundColor: "color-mix(in srgb, var(--primary) 14%, transparent)",
              color: "var(--primary)",
              borderColor: "color-mix(in srgb, var(--primary) 28%, transparent)",
            }}
          >
            Next
          </span>
        ) : isLocked ? (
          <span
            className="hidden sm:inline-block text-xs font-semibold px-2 py-0.5 rounded-md border shrink-0"
            style={{
              backgroundColor: "var(--surface-2)",
              color: "var(--text-muted)",
              borderColor: "var(--border)",
            }}
          >
            Locked
          </span>
        ) : null}

        {/* Type Pill */}
        {lessonType === 'video' ? (
          <span
            className="hidden sm:inline-flex text-xs font-semibold px-2 py-0.5 rounded-md border items-center gap-1 shrink-0"
            style={{
              backgroundColor: "color-mix(in srgb, var(--primary) 14%, transparent)",
              color: "var(--primary)",
              borderColor: "color-mix(in srgb, var(--primary) 28%, transparent)",
            }}
          >
            <Play size={10} className="fill-current" /> Video
          </span>
        ) : lessonType === 'mcq' ? (
          <span
            className="hidden sm:inline-flex text-xs font-semibold px-2 py-0.5 rounded-md border items-center gap-1 shrink-0"
            style={{
              backgroundColor: "color-mix(in srgb, var(--accent-indigo) 14%, transparent)",
              color: "var(--accent-indigo)",
              borderColor: "color-mix(in srgb, var(--accent-indigo) 28%, transparent)",
            }}
          >
            <HelpCircle size={11} /> MCQ Test
          </span>
        ) : lessonType === 'assignment' || lessonType === 'project' ? (
          <span
            className="hidden sm:inline-flex text-xs font-semibold px-2 py-0.5 rounded-md border items-center gap-1 shrink-0"
            style={{
              backgroundColor: "color-mix(in srgb, var(--warning) 14%, transparent)",
              color: "var(--warning)",
              borderColor: "color-mix(in srgb, var(--warning) 28%, transparent)",
            }}
          >
            <PenTool size={10} /> Practical
          </span>
        ) : (
          <span
            className="hidden sm:inline-flex text-xs font-semibold px-2 py-0.5 rounded-md border items-center gap-1 shrink-0"
            style={{
              backgroundColor: "color-mix(in srgb, var(--primary) 14%, transparent)",
              color: "var(--primary)",
              borderColor: "color-mix(in srgb, var(--primary) 28%, transparent)",
            }}
          >
            <BookOpen size={10} /> Theory
          </span>
        )}

        {/* Duration */}
        <span className="text-xs font-medium w-12 text-right hidden sm:inline-block shrink-0" style={{ color: "var(--text-muted)" }}>
          {durationText}
        </span>

        {/* Lock indicator if lesson is scheduled/locked */}
        {isLocked && (
          <div className="w-5 h-5 flex items-center justify-center text-slate-400 shrink-0" title="Lesson Locked">
            <Lock size={12} />
          </div>
        )}
      </div>
    </div>
  );
}

