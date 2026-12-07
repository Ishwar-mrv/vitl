"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { getOfflineData, saveOfflineData, OFFLINE_KEYS } from "@/lib/offline-store";
import { pluralize, formatTitleCase } from "@/lib/ui-helpers";
import { ScreenHeader, ProgressBar, EmptyState } from "@/components/ui/MobilePrimitives";
import { 
  Play, 
  BookOpen, 
  Layers, 
  Clock, 
  MoreVertical, 
  Search, 
  Check, 
  FileText, 
  RotateCcw, 
  ArrowRight,
  GraduationCap,
  Code2,
  FileSpreadsheet,
  Cpu,
  ShieldCheck,
  ShoppingBag,
  Phone,
  MessageCircle,
  X
} from "lucide-react";

interface CourseBannerProps {
  imageUrl?: string | null;
  title: string;
  accentGradient: string;
  icon: React.ReactNode;
  badges?: React.ReactNode;
  heightClass?: string;
}

function getCourseVisuals(title: string) {
  const titleLower = (title || "").toLowerCase();
  if (titleLower.includes("web") || titleLower.includes("html") || titleLower.includes("css")) {
    return {
      icon: <Code2 size={22} />,
      iconBg: "bg-orange-500/15 text-orange-500 border-orange-500/25",
      accentGradient: "from-orange-500/20 via-amber-500/10 to-slate-900/5",
    };
  }
  if (titleLower.includes("python") || titleLower.includes("programming") || titleLower.includes("code") || titleLower.includes("dsa") || titleLower.includes("algorithm")) {
    return {
      icon: <Code2 size={22} />,
      iconBg: "bg-blue-500/15 text-blue-500 border-blue-500/25",
      accentGradient: "from-blue-600/20 via-sky-500/10 to-indigo-500/10",
    };
  }
  if (titleLower.includes("security") || titleLower.includes("cyber") || titleLower.includes("ethical")) {
    return {
      icon: <ShieldCheck size={22} />,
      iconBg: "bg-emerald-500/15 text-emerald-500 border-emerald-500/25",
      accentGradient: "from-emerald-600/20 via-teal-500/10 to-slate-500/10",
    };
  }
  if (titleLower.includes("excel") || titleLower.includes("office") || titleLower.includes("tally") || titleLower.includes("workspace")) {
    return {
      icon: <FileSpreadsheet size={22} />,
      iconBg: "bg-emerald-500/15 text-emerald-500 border-emerald-500/25",
      accentGradient: "from-emerald-500/20 via-green-500/10 to-teal-500/10",
    };
  }
  if (titleLower.includes("ai") || titleLower.includes("prompt") || titleLower.includes("machine") || titleLower.includes("artificial")) {
    return {
      icon: <Cpu size={22} />,
      iconBg: "bg-violet-500/15 text-violet-500 border-violet-500/25",
      accentGradient: "from-violet-600/20 via-fuchsia-500/10 to-indigo-500/10",
    };
  }
  return {
    icon: <GraduationCap size={22} />,
    iconBg: "bg-sky-500/15 text-sky-500 border-sky-500/25",
    accentGradient: "from-sky-500/20 via-blue-500/10 to-indigo-500/10",
  };
}

function resolveCourseImageUrl(course: any): string | null {
  const raw = course?.image_url || course?.thumbnail_url || course?.banner_url || course?.cover_image;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function CourseBanner({
  imageUrl,
  title,
  accentGradient,
  icon,
  badges,
  heightClass = "aspect-video",
}: CourseBannerProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  const showImage = Boolean(imageUrl && !imgFailed);

  return (
    <div
      className={`relative w-full ${heightClass} overflow-hidden border-b`}
      style={{
        backgroundColor: "var(--surface-2)",
        borderColor: "var(--border)",
      }}
    >
      {showImage ? (
        <>
          <img
            src={imageUrl as string}
            alt={title}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/15 to-slate-950/35 pointer-events-none"
          />
        </>
      ) : (
        <div
          className={`w-full h-full bg-gradient-to-br ${accentGradient} flex items-center justify-center relative`}
        >
          <div
            className="w-12 h-12 rounded-2xl border flex items-center justify-center shadow-xs backdrop-blur-xs"
            style={{
              backgroundColor: "color-mix(in srgb, var(--surface) 82%, transparent)",
              borderColor: "var(--border)",
              color: "var(--primary)",
            }}
          >
            {icon}
          </div>
        </div>
      )}

      {badges && (
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-end gap-1.5 flex-wrap pointer-events-none">
          {badges}
        </div>
      )}
    </div>
  );
}

interface CoursesClientProps {
  initialEnrollments: any[];
  allCourses: any[];
  modulesCountMap: Record<string, number>;
  lessonsCountMap: Record<string, number>;
  studentId: string;
}

export function CoursesClient({
  initialEnrollments: propEnrollments,
  allCourses: propAllCourses,
  modulesCountMap: propModulesCountMap,
  lessonsCountMap: propLessonsCountMap,
  studentId,
}: CoursesClientProps) {
  const [activeTab, setActiveTab] = useState<"all" | "enrolled" | "available">("all");
  const [exploreFilter, setExploreFilter] = useState<"all" | "free" | "paid" | "popular">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [inquiryCourse, setInquiryCourse] = useState<any | null>(null);

  // Safe offline hydration inside useEffect to prevent React 19 hydration mismatch
  const [cachedData, setCachedData] = useState<any>(null);

  useEffect(() => {
    if (!propEnrollments || propEnrollments.length === 0) {
      const cached = getOfflineData<any>(OFFLINE_KEYS.COURSES);
      if (cached) {
        setCachedData(cached);
      }
    }
  }, [propEnrollments]);

  const initialEnrollments: any[] = (propEnrollments && propEnrollments.length > 0) ? propEnrollments : (cachedData?.initialEnrollments || []);
  const allCourses: any[] = (propAllCourses && propAllCourses.length > 0) ? propAllCourses : (cachedData?.allCourses || []);
  const modulesCountMap = propModulesCountMap || cachedData?.modulesCountMap || {};
  const lessonsCountMap = propLessonsCountMap || cachedData?.lessonsCountMap || {};

  // Auto-cache courses whenever valid server data is provided
  useEffect(() => {
    if (propEnrollments && propEnrollments.length > 0) {
      saveOfflineData(OFFLINE_KEYS.COURSES, {
        initialEnrollments: propEnrollments,
        allCourses: propAllCourses,
        modulesCountMap: propModulesCountMap,
        lessonsCountMap: propLessonsCountMap,
      });
    }
  }, [propEnrollments, propAllCourses, propModulesCountMap, propLessonsCountMap]);

  // Prepare Enrolled Courses data
  const enrolledCourses = useMemo(() => {
    return (initialEnrollments || []).map((enrollment: any) => {
      const course = enrollment.courses || {};
      const courseId = enrollment.course_id;
      const progress = typeof enrollment.progress_percentage === "number"
        ? Math.min(Math.max(enrollment.progress_percentage, 0), 100)
        : 0;
      const isCompleted = progress >= 100;
      
      const modulesCount = modulesCountMap[courseId] ?? (course.curriculum?.length || 0);
      const lessonsCount = lessonsCountMap[courseId] ?? 0;
      const duration = course.duration || "Self-Paced";

      const visuals = getCourseVisuals(course.title || "");

      return {
        id: enrollment.id,
        courseId,
        title: course.title || "Course Title",
        subtitle: course.description || "Comprehensive institute verified curriculum",
        imageUrl: resolveCourseImageUrl(course),
        batch: enrollment.batch || null,
        progress,
        isCompleted,
        duration,
        modulesCount,
        lessonsCount,
        icon: visuals.icon,
        accentGradient: visuals.accentGradient,
        nextLessonId: enrollment.next_lesson_id || null,
      };
    });
  }, [initialEnrollments, modulesCountMap, lessonsCountMap]);

  // Dynamic Explore courses derived 100% from Supabase courses
  const exploreCoursesCatalog = useMemo(() => {
    const enrolledIds = new Set((initialEnrollments || []).map((e: any) => e.course_id));

    if (!allCourses || allCourses.length === 0) {
      return [];
    }

    return allCourses
      .filter((c: any) => !enrolledIds.has(c.id))
      .map((c: any, idx: number) => {
        const visuals = getCourseVisuals(c.title || "");

        // Proper fee calculation from DB columns (fee & discount_fee)
        const fee = typeof c.fee === "number" ? c.fee : (typeof c.price === "number" ? c.price : 0);
        const discountFee = typeof c.discount_fee === "number" ? c.discount_fee : 0;
        
        let priceStr = "Free";
        let origPriceStr = "";
        let discountStr = "";
        const isPaid = (fee > 0 || discountFee > 0);

        if (discountFee > 0 && fee > discountFee) {
          priceStr = `₹${discountFee.toLocaleString("en-IN")}`;
          origPriceStr = `₹${fee.toLocaleString("en-IN")}`;
          discountStr = `${Math.round(((fee - discountFee) / fee) * 100)}% OFF`;
        } else if (fee > 0) {
          priceStr = `₹${fee.toLocaleString("en-IN")}`;
        } else if (discountFee > 0) {
          priceStr = `₹${discountFee.toLocaleString("en-IN")}`;
        }

        const features = (c.key_features && Array.isArray(c.key_features) && c.key_features.length > 0)
          ? c.key_features.slice(0, 3)
          : ["Practical Projects", "Certificate on Completion", "Expert Mentorship"];

        return {
          id: c.id,
          title: c.title || "Course",
          subtitle: c.description || "Comprehensive institute verified curriculum",
          imageUrl: resolveCourseImageUrl(c),
          duration: c.duration || "Self-Paced",
          modules: modulesCountMap[c.id] ?? (c.curriculum?.length || 0),
          lessons: lessonsCountMap[c.id] ?? 0,
          price: priceStr,
          originalPrice: origPriceStr,
          discount: discountStr,
          isPopular: Boolean(c.is_featured || idx === 0),
          isNew: idx < 3,
          isPaid,
          features,
          icon: visuals.icon,
          accentGradient: visuals.accentGradient,
        };
      });
  }, [allCourses, initialEnrollments, modulesCountMap, lessonsCountMap]);

  // Filter explore courses
  const filteredExploreCourses = useMemo(() => {
    return exploreCoursesCatalog.filter(c => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = c.title.toLowerCase().includes(q);
        const matchSub = c.subtitle.toLowerCase().includes(q);
        if (!matchTitle && !matchSub) return false;
      }
      if (exploreFilter === "popular") return c.isPopular;
      if (exploreFilter === "free") return !c.isPaid;
      if (exploreFilter === "paid") return c.isPaid;
      return true;
    });
  }, [exploreCoursesCatalog, searchQuery, exploreFilter]);

  const totalAllCount = enrolledCourses.length + exploreCoursesCatalog.length;

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      {/* 1. Page Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <ScreenHeader
          title="My Courses"
          backHref="/dashboard"
          backLabel="Back to Dashboard"
        />
      </div>

      {/* 2. Horizontal Navigation Tabs */}
      <div className="border-b border-slate-200 flex items-center gap-4 sm:gap-7 overflow-x-auto scrollbar-hide text-xs sm:text-sm font-semibold text-slate-500 pb-1">
        <button
          type="button"
          onClick={() => setActiveTab("all")}
          className={`pb-2 -mb-[5px] transition-all duration-150 cursor-pointer whitespace-nowrap min-h-[44px] flex items-center touch-manipulation ${
            activeTab === "all"
              ? "text-blue-600 font-bold border-b-2 border-blue-600"
              : "text-slate-600 font-medium hover:text-slate-900 border-b-2 border-transparent"
          }`}
        >
          <span className="sm:hidden">All ({totalAllCount})</span>
          <span className="hidden sm:inline">All Courses ({totalAllCount})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("enrolled")}
          className={`pb-2 -mb-[5px] transition-all duration-150 cursor-pointer whitespace-nowrap min-h-[44px] flex items-center touch-manipulation ${
            activeTab === "enrolled"
              ? "text-blue-600 font-bold border-b-2 border-blue-600"
              : "text-slate-600 font-medium hover:text-slate-900 border-b-2 border-transparent"
          }`}
        >
          <span className="sm:hidden">Enrolled ({enrolledCourses.length})</span>
          <span className="hidden sm:inline">My Enrolled Courses ({enrolledCourses.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("available")}
          className={`pb-2 -mb-[5px] transition-all duration-150 cursor-pointer whitespace-nowrap min-h-[44px] flex items-center touch-manipulation ${
            activeTab === "available"
              ? "text-blue-600 font-bold border-b-2 border-blue-600"
              : "text-slate-600 font-medium hover:text-slate-900 border-b-2 border-transparent"
          }`}
        >
          <span className="sm:hidden">Available ({exploreCoursesCatalog.length})</span>
          <span className="hidden sm:inline">Available Courses ({exploreCoursesCatalog.length})</span>
        </button>
      </div>

      {/* 3. Section: Your Enrolled Courses */}
      {(activeTab === "enrolled" || activeTab === "all") && (
        <section className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <h2 className="text-sm font-bold text-slate-900">Your Enrolled Courses</h2>
            {activeTab === "enrolled" ? (
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                className="min-h-[44px] text-xs font-bold text-slate-700 hover:text-slate-900 border border-slate-200 hover:border-slate-300 rounded-xl px-3 transition-all flex items-center gap-1 shadow-2xs whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
              >
                <span>Show all courses</span>
                <ArrowRight size={13} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab("enrolled")}
                className="min-h-[44px] text-xs font-bold text-blue-600 hover:text-blue-700 border border-blue-200 hover:border-blue-300 rounded-xl px-3 transition-all flex items-center gap-1 shadow-2xs whitespace-nowrap shrink-0 cursor-pointer touch-manipulation"
              >
                <span className="sm:hidden">View all</span>
                <span className="hidden sm:inline">View enrolled ({enrolledCourses.length})</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>

          {/* Enrolled Courses Cards Grid or Empty State */}
          {enrolledCourses.length === 0 ? (
            <EmptyState
              icon={<BookOpen size={24} />}
              title="No enrolled courses yet"
              description="Explore our available courses below and apply to start learning."
              actionLabel="Browse courses"
              onAction={() => setActiveTab("available")}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {enrolledCourses.map((course: any) => (
                <div
                  key={course.id}
                  className="group rounded-2xl border overflow-hidden shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md flex flex-col justify-between"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div>
                    <CourseBanner
                      imageUrl={course.imageUrl}
                      title={formatTitleCase(course.title)}
                      accentGradient={course.accentGradient}
                      icon={course.icon}
                      badges={
                        <>
                          {course.batch && (
                            <span
                              className="text-[11px] font-semibold text-white bg-slate-900/75 border border-white/15 backdrop-blur-md px-2 py-0.5 rounded-md max-w-[140px] truncate"
                              title={`Batch: ${course.batch}`}
                            >
                              {course.batch}
                            </span>
                          )}
                          {course.isCompleted ? (
                            <span className="text-[11px] font-bold text-white bg-emerald-600/90 border border-emerald-400/30 backdrop-blur-md px-2 py-0.5 rounded-md inline-flex items-center gap-1 shrink-0">
                              <Check size={11} />
                              Completed
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold text-slate-950 bg-amber-400/95 border border-amber-300/40 backdrop-blur-md px-2 py-0.5 rounded-md inline-flex items-center gap-1 shrink-0">
                              <Clock size={11} />
                              In progress
                            </span>
                          )}
                        </>
                      }
                    />

                    <div className="p-4 pb-0">
                      <h3
                        className="text-sm font-bold leading-snug line-clamp-2"
                        style={{ color: "var(--text)" }}
                      >
                        {formatTitleCase(course.title)}
                      </h3>
                    </div>
                  </div>

                  <div className="p-4 pt-3 space-y-3 mt-auto">
                    {/* Progress Bar */}
                    <ProgressBar
                      value={course.progress}
                      label={pluralize(course.modulesCount, "module")}
                      rightLabel={`${course.progress}% complete`}
                    />

                    {/* Meta items: Duration & Modules */}
                    <div
                      className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-medium pt-2.5 border-t"
                      style={{ color: "var(--text-muted)", borderColor: "var(--border)" }}
                    >
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <Clock size={12} className="shrink-0" style={{ color: "var(--primary)" }} />
                        <span className="truncate">{course.duration}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                        <BookOpen size={12} className="shrink-0" style={{ color: "var(--primary)" }} />
                        <span>{pluralize(course.modulesCount, "module")}</span>
                      </span>
                    </div>

                    {/* Action Buttons: Start / Review & View Syllabus */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Link
                        href={`/curriculum?course=${course.courseId}`}
                        className="btn-app-primary text-xs px-2.5 flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        {course.isCompleted ? (
                          <>
                            <RotateCcw size={13} className="shrink-0" />
                            <span>Review course</span>
                          </>
                        ) : (
                          <>
                            <Play size={12} className="fill-current shrink-0" />
                            <span>Start</span>
                          </>
                        )}
                      </Link>

                      <Link
                        href={`/curriculum?course=${course.courseId}&tab=syllabus`}
                        className="btn-app-secondary text-xs px-2.5 flex items-center justify-center text-center whitespace-nowrap"
                      >
                        <span>View syllabus</span>
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. Section: Available Courses */}
      {(activeTab === "available" || activeTab === "all") && (
        <section className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3.5">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <h2 className="text-sm font-bold text-slate-900">
              Available Courses ({exploreCoursesCatalog.length})
            </h2>

            {/* Filter pills and mini search */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
              {/* Search box */}
              <div className="relative w-full sm:w-56">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  placeholder="Search courses..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full min-h-[44px] pl-9 pr-9 py-2 text-sm rounded-xl border outline-none focus:border-[var(--primary)] font-medium transition-colors"
                  style={{
                    backgroundColor: "var(--surface-2)",
                    borderColor: "var(--border)",
                    color: "var(--text)",
                  }}
                />
                {searchQuery.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear course search"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface)] cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Filter pills */}
              <div className="flex items-center gap-1.5 text-xs font-bold overflow-x-auto scrollbar-hide">
                {(["all", "free", "paid", "popular"] as const).map((filterKey) => (
                  <button
                    key={filterKey}
                    type="button"
                    onClick={() => setExploreFilter(filterKey)}
                    className={`flex-1 sm:flex-initial min-h-[44px] px-3 py-1.5 rounded-xl transition-all duration-150 cursor-pointer text-center whitespace-nowrap capitalize touch-manipulation ${
                      exploreFilter === filterKey
                        ? "bg-[var(--primary)] text-white shadow-2xs"
                        : "border hover:opacity-90"
                    }`}
                    style={
                      exploreFilter === filterKey
                        ? undefined
                        : {
                            backgroundColor: "var(--surface-2)",
                            color: "var(--text)",
                            borderColor: "var(--border)",
                          }
                    }
                  >
                    {filterKey}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Explore Courses Cards Grid */}
          {filteredExploreCourses.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
              {filteredExploreCourses.map((course: any) => (
                <div
                  key={course.id}
                  className="group rounded-2xl border shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md flex flex-col justify-between min-w-0 overflow-hidden"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div className="min-w-0">
                    {/* Top: Course Cover Image or Themed Fallback + Badges */}
                    <CourseBanner
                      imageUrl={course.imageUrl}
                      title={formatTitleCase(course.title)}
                      accentGradient={course.accentGradient}
                      icon={course.icon}
                      badges={
                        <>
                          {course.isPopular && (
                            <span className="text-[11px] font-bold text-slate-950 bg-amber-400/95 border border-amber-300/40 backdrop-blur-md px-2 py-0.5 rounded-md whitespace-nowrap">
                              Popular
                            </span>
                          )}
                          <span
                            className={`text-[11px] font-bold backdrop-blur-md px-2 py-0.5 rounded-md whitespace-nowrap border ${
                              course.isPaid
                                ? "bg-slate-900/75 text-white border-white/15"
                                : "bg-emerald-600/90 text-white border-emerald-400/30"
                            }`}
                          >
                            {course.isPaid ? "Paid" : "Free"}
                          </span>
                        </>
                      }
                    />

                    {/* Title & Meta */}
                    <div className="p-4 pb-0 space-y-2.5 min-w-0">
                      <h3
                        className="text-sm font-bold leading-snug line-clamp-2"
                        style={{ color: "var(--text)" }}
                      >
                        {formatTitleCase(course.title)}
                      </h3>

                      {/* Meta: Duration & Modules */}
                      <div
                        className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-medium pt-2.5 border-t"
                        style={{ color: "var(--text-muted)", borderColor: "var(--border)" }}
                      >
                        <span className="inline-flex items-center gap-1 min-w-0">
                          <Clock size={12} className="shrink-0" style={{ color: "var(--primary)" }} />
                          <span className="truncate">{course.duration}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                          <BookOpen size={12} className="shrink-0" style={{ color: "var(--primary)" }} />
                          <span>{pluralize(course.modules, "module")}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bottom: Pricing + Action Buttons aligned across row */}
                  <div className="p-4 pt-3 space-y-3 mt-auto">
                    {/* Pricing row */}
                    <div className="flex items-baseline flex-wrap gap-2 min-h-[24px]">
                      <span className="text-base font-black" style={{ color: "var(--text)" }}>
                        {course.price}
                      </span>
                      {course.originalPrice && (
                        <span
                          className="text-xs line-through font-medium"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {course.originalPrice}
                        </span>
                      )}
                      {course.discount && (
                        <span
                          className="text-[11px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap border"
                          style={{
                            backgroundColor: "color-mix(in srgb, var(--success) 14%, transparent)",
                            color: "var(--success)",
                            borderColor: "color-mix(in srgb, var(--success) 30%, transparent)",
                          }}
                        >
                          {course.discount}
                        </span>
                      )}
                    </div>

                    {/* Action Buttons: Enroll Now & View Details */}
                    <div
                      className="grid grid-cols-2 gap-2 pt-2.5 border-t"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <button
                        type="button"
                        onClick={() => setInquiryCourse(course)}
                        className="btn-app-primary text-xs px-2.5 flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <ShoppingBag size={13} className="shrink-0" />
                        <span>Enroll now</span>
                      </button>

                      <Link
                        href={`/curriculum?course=${course.id}&tab=syllabus`}
                        className="btn-app-secondary text-xs px-2.5 flex items-center justify-center text-center whitespace-nowrap"
                      >
                        <span>View details</span>
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<BookOpen size={24} />}
              title="No matching courses"
              description="No courses matched your current search or filter."
              actionLabel="Reset filters"
              onAction={() => {
                setSearchQuery("");
                setExploreFilter("all");
              }}
            />
          )}
        </section>
      )}

      {/* 5. Course Admission & Inquiry Modal */}
      {inquiryCourse && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setInquiryCourse(null)}
        >
          <div
            className="rounded-2xl shadow-2xl max-w-md w-full border relative overflow-hidden animate-in zoom-in-95 duration-150"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Banner */}
            <CourseBanner
              imageUrl={inquiryCourse.imageUrl}
              title={formatTitleCase(inquiryCourse.title)}
              accentGradient={inquiryCourse.accentGradient}
              icon={inquiryCourse.icon}
              heightClass="h-36"
            />

            {/* Close Button */}
            <button
              type="button"
              onClick={() => setInquiryCourse(null)}
              className="absolute top-2.5 right-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-slate-950/60 text-white hover:bg-slate-950/80 backdrop-blur-md border border-white/15 transition-colors cursor-pointer"
              aria-label="Close course admission modal"
            >
              <X size={18} />
            </button>

            <div className="p-5 space-y-4">
              {/* Modal Header */}
              <div className="min-w-0">
                <div
                  className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full mb-1.5 border"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--primary) 14%, transparent)",
                    color: "var(--primary)",
                    borderColor: "color-mix(in srgb, var(--primary) 28%, transparent)",
                  }}
                >
                  <ShieldCheck size={12} />
                  <span>Verified Institute Admission</span>
                </div>
                <h3 className="text-base font-bold leading-snug line-clamp-2" style={{ color: "var(--text)" }}>
                  {formatTitleCase(inquiryCourse.title)}
                </h3>
              </div>

              {/* Quick Specs Badges */}
              <div
                className="border rounded-xl p-3 grid grid-cols-3 gap-2 text-center"
                style={{
                  backgroundColor: "var(--surface-2)",
                  borderColor: "var(--border)",
                }}
              >
                <div>
                  <span className="block text-xs font-semibold" style={{ color: "var(--text-muted)" }}>Duration</span>
                  <span className="text-xs font-bold" style={{ color: "var(--text)" }}>{inquiryCourse.duration}</span>
                </div>
                <div>
                  <span className="block text-xs font-semibold" style={{ color: "var(--text-muted)" }}>Modules</span>
                  <span className="text-xs font-bold" style={{ color: "var(--text)" }}>{pluralize(inquiryCourse.modules, "module")}</span>
                </div>
                <div>
                  <span className="block text-xs font-semibold" style={{ color: "var(--text-muted)" }}>Fee</span>
                  <span className="text-xs font-black" style={{ color: "var(--primary)" }}>{inquiryCourse.price}</span>
                </div>
              </div>

              {/* Admission Guidance Notice */}
              <div className="text-xs bg-amber-500/10 border border-amber-500/25 rounded-xl p-3 space-y-1">
                <p className="font-bold text-amber-600 dark:text-amber-300 text-xs">
                  Direct Institute Admission Notice
                </p>
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                  Offline and online admission options are available. Connect with faculty on WhatsApp or phone for batch timings and fee details.
                </p>
              </div>

              {/* Contact Action Buttons */}
              <div className="space-y-2 pt-1">
                <a
                  href={`https://wa.me/918103170595?text=${encodeURIComponent(
                    `Hello Vision Computer Institute,\n\nI want to enroll in the "${inquiryCourse.title}" course.\nPlease share admission process, upcoming batch timings and payment details.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-app-primary w-full bg-emerald-600 hover:bg-emerald-700 flex items-center justify-center gap-2"
                >
                  <MessageCircle size={16} />
                  <span>Chat on WhatsApp</span>
                </a>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href="tel:+918103170595"
                    className="btn-app-secondary w-full flex items-center justify-center gap-1.5 text-xs"
                  >
                    <Phone size={14} />
                    <span>Call institute</span>
                  </a>

                  <Link
                    href={`/curriculum?course=${inquiryCourse.id}&tab=syllabus`}
                    onClick={() => setInquiryCourse(null)}
                    className="btn-app-secondary w-full flex items-center justify-center gap-1.5 text-xs"
                  >
                    <BookOpen size={14} style={{ color: "var(--primary)" }} />
                    <span>View syllabus</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
