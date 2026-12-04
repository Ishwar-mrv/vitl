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

      // Custom icon and color based on title/code
      const titleLower = (course.title || "").toLowerCase();
      let icon = <Layers size={22} />;
      let iconBg = "bg-sky-500 text-white";

      if (titleLower.includes("dca") || titleLower.includes("computer")) {
        icon = <Layers size={22} />;
        iconBg = "bg-sky-500 text-white";
      } else if (titleLower.includes("excel") || titleLower.includes("office") || titleLower.includes("tally")) {
        icon = <FileSpreadsheet size={22} />;
        iconBg = "bg-emerald-600 text-white";
      } else if (titleLower.includes("ai") || titleLower.includes("prompt") || titleLower.includes("machine")) {
        icon = <Cpu size={22} />;
        iconBg = "bg-rose-500 text-white";
      } else if (titleLower.includes("python") || titleLower.includes("programming") || titleLower.includes("web") || titleLower.includes("code")) {
        icon = <Code2 size={22} />;
        iconBg = "bg-blue-600 text-white";
      }

      return {
        id: enrollment.id,
        courseId,
        title: course.title || "Course Title",
        subtitle: course.description || "Comprehensive institute verified curriculum",
        batch: enrollment.batch || null,
        progress,
        isCompleted,
        duration,
        modulesCount,
        lessonsCount,
        icon,
        iconBg,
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
        const titleLower = (c.title || "").toLowerCase();
        let iconBg = "bg-purple-100 text-purple-600";
        let iconType = "cap";

        if (titleLower.includes("web") || titleLower.includes("html") || titleLower.includes("css")) {
          iconBg = "bg-orange-100 text-orange-600";
          iconType = "html";
        } else if (titleLower.includes("python") || titleLower.includes("programming") || titleLower.includes("code")) {
          iconBg = "bg-sky-100 text-sky-600";
          iconType = "python";
        } else if (titleLower.includes("security") || titleLower.includes("cyber") || titleLower.includes("ethical")) {
          iconBg = "bg-slate-100 text-slate-700";
          iconType = "shield";
        } else if (titleLower.includes("excel") || titleLower.includes("office") || titleLower.includes("tally")) {
          iconBg = "bg-emerald-100 text-emerald-700";
          iconType = "cap";
        }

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
          iconBg,
          iconType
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
      {/* 1. Page Header & Hero Banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <ScreenHeader
          title="My Courses"
          subtitle="Continue your learning journey with Vision Learn"
          backHref="/dashboard"
          backLabel="Back to Dashboard"
        />

        {/* Small Inspirational Hero Banner */}
        <div className="hidden md:flex bg-gradient-to-r from-sky-100/80 via-sky-50 to-blue-100/70 border border-sky-200/60 rounded-xl p-3 sm:px-4 sm:py-2.5 relative overflow-hidden items-center justify-between gap-3 shadow-2xs w-full md:w-auto md:min-w-[420px]">
          <div className="relative z-10 min-w-0">
            <h2 className="text-sm font-bold text-slate-900 tracking-tight leading-tight">
              Learn • Practice • Succeed
            </h2>
            <p className="text-xs text-slate-600 font-medium mt-0.5 max-w-xs leading-snug">
              Build your skills with expert designed courses and real-world projects.
            </p>
          </div>

          {/* Background Desk Image smoothly blended */}
          <div className="hidden sm:block relative shrink-0 w-28 h-14 rounded-lg overflow-hidden border border-white/60 shadow-2xs">
            <img 
              src="/images/course_banner_desk.jpg" 
              alt="Study desk illustration" 
              width={112}
              height={56}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover" 
            />
            <div className="absolute inset-0 bg-gradient-to-r from-sky-50/50 via-transparent to-transparent" />
          </div>
        </div>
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
            <div>
              <h2 className="text-sm font-bold text-slate-900">Your Enrolled Courses</h2>
              <p className="hidden sm:block text-xs text-slate-600 font-medium mt-0.5">
                Courses you have joined. Continue learning from where you left.
              </p>
            </div>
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
                  className="bg-white rounded-xl border border-slate-200/80 hover:border-slate-300 p-4 space-y-3 shadow-2xs transition-all duration-150 hover:shadow-xs flex flex-col justify-between"
                >
                  {/* Header: Icon + Badges on Top Row, Title Full-Width below */}
                  <div className="space-y-2">
                    {/* Top Row: Icon on left, Batch & Status badges on right */}
                    <div className="flex items-center justify-between gap-2">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs font-bold text-xs ${course.iconBg}`}>
                        {course.icon}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap justify-end">
                        {course.batch && (
                          <span 
                            className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200/80 px-2 py-0.5 rounded-md inline-flex items-center gap-1 max-w-[160px] truncate"
                            title={`Batch: ${course.batch}`}
                          >
                            <span className="truncate">{course.batch}</span>
                          </span>
                        )}
                        {course.isCompleted ? (
                          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-md inline-flex items-center gap-1 shrink-0">
                            <Check size={12} />
                            Completed
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-md inline-flex items-center gap-1 shrink-0">
                            <Clock size={12} />
                            In progress
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Title & Subtitle - Full Width, line-clamp-2 */}
                    <div className="pt-0.5">
                      <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                        {formatTitleCase(course.title)}
                      </h3>
                      {course.subtitle && (
                        <p className="text-xs text-slate-600 font-normal line-clamp-1 mt-0.5">
                          {course.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {/* Progress Bar (8px height + label below) */}
                    <ProgressBar
                      value={course.progress}
                      label={pluralize(course.lessonsCount, "lesson")}
                      rightLabel={`${course.progress}% complete`}
                    />

                    {/* Meta items: Duration, Modules, Lessons */}
                    <div className="flex items-center justify-between text-xs font-medium text-slate-600 pt-2 border-t border-slate-100">
                      <span className="flex items-center gap-1 shrink-0">
                        <Clock size={12} className="text-blue-600 shrink-0" />
                        <span>{course.duration}</span>
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        <BookOpen size={12} className="text-blue-600 shrink-0" />
                        <span>{pluralize(course.modulesCount, "module")}</span>
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        <FileText size={12} className="text-blue-600 shrink-0" />
                        <span>{pluralize(course.lessonsCount, "lesson")}</span>
                      </span>
                    </div>
                  </div>

                  {/* Action Buttons: Continue Learning & View Syllabus */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Link
                      href={course.nextLessonId ? `/curriculum?course=${course.courseId}&lessonId=${course.nextLessonId}` : `/curriculum?course=${course.courseId}`}
                      className="btn-app-primary text-xs flex items-center justify-center gap-1.5"
                    >
                      {course.isCompleted ? (
                        <>
                          <RotateCcw size={13} />
                          <span>Review course</span>
                        </>
                      ) : (
                        <>
                          <Play size={12} className="fill-current" />
                          <span>Continue</span>
                        </>
                      )}
                    </Link>

                    <Link
                      href={`/curriculum?course=${course.courseId}&tab=syllabus`}
                      className="btn-app-secondary text-xs flex items-center justify-center text-center"
                    >
                      <span>View syllabus</span>
                    </Link>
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
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Available Courses ({exploreCoursesCatalog.length})
              </h2>
              <p className="hidden sm:block text-xs text-slate-600 font-medium mt-0.5">
                Explore additional institute courses, syllabus & certifications to expand your skills.
              </p>
            </div>

            {/* Filter pills and mini search */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
              {/* Search box */}
              <div className="relative w-full sm:w-52">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search courses, modules..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-500 font-medium placeholder:text-slate-500"
                />
              </div>

              {/* Filter pills */}
              <div className="flex items-center gap-1.5 text-xs font-bold">
                {(["all", "free", "paid", "popular"] as const).map((filterKey) => (
                  <button
                    key={filterKey}
                    type="button"
                    onClick={() => setExploreFilter(filterKey)}
                    className={`flex-1 sm:flex-initial min-h-[44px] px-3 py-1.5 rounded-xl transition-all duration-150 cursor-pointer text-center whitespace-nowrap capitalize touch-manipulation ${
                      exploreFilter === filterKey ? "bg-blue-600 text-white shadow-2xs" : "bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200/80"
                    }`}
                  >
                    {filterKey}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Explore Courses Cards Grid */}
          {filteredExploreCourses.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredExploreCourses.map((course: any) => (
                <div
                  key={course.id}
                  className="bg-white rounded-xl border border-slate-200/80 hover:border-slate-300 p-4 space-y-3 shadow-2xs transition-all duration-150 hover:shadow-xs flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    {/* Top: Icon + Badges */}
                    <div className="flex items-start justify-between gap-2">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${course.iconBg}`}>
                        {course.iconType === "cap" && <GraduationCap size={18} />}
                        {course.iconType === "html" && <Code2 size={18} />}
                        {course.iconType === "python" && <Code2 size={18} />}
                        {course.iconType === "shield" && <ShieldCheck size={18} />}
                      </div>

                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        {course.isPopular && (
                          <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200/70 px-2 py-0.5 rounded-md">
                            Popular
                          </span>
                        )}
                        <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200/70 px-2 py-0.5 rounded-md">
                          {course.isPaid ? "Paid" : "Free"}
                        </span>
                      </div>
                    </div>

                    {/* Title & Subtitle */}
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                        {formatTitleCase(course.title)}
                      </h3>
                      <p className="text-xs text-slate-600 font-normal mt-0.5 line-clamp-2">
                        {course.subtitle}
                      </p>
                    </div>

                    {/* Meta: Duration, Modules, Lessons */}
                    <div className="flex items-center justify-between text-xs font-medium text-slate-600 pt-2 border-t border-slate-100">
                      <span className="flex items-center gap-1 shrink-0">
                        <Clock size={12} className="text-blue-600 shrink-0" />
                        <span>{course.duration}</span>
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        <BookOpen size={12} className="text-blue-600 shrink-0" />
                        <span>{pluralize(course.modules, "module")}</span>
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        <FileText size={12} className="text-blue-600 shrink-0" />
                        <span>{pluralize(course.lessons, "lesson")}</span>
                      </span>
                    </div>

                    {/* Pricing row */}
                    <div className="flex items-baseline gap-2 pt-1">
                      <span className="text-base font-black text-slate-900">{course.price}</span>
                      {course.originalPrice && (
                        <span className="text-xs text-slate-500 line-through font-medium">{course.originalPrice}</span>
                      )}
                      {course.discount && (
                        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                          {course.discount}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Bottom Action Buttons: Enroll Now & View Details */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                    <button 
                      type="button"
                      onClick={() => setInquiryCourse(course)}
                      className="btn-app-primary text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingBag size={13} />
                      <span>Enroll now</span>
                    </button>

                    <Link
                      href={`/curriculum?course=${course.id}&tab=syllabus`}
                      className="btn-app-secondary text-xs flex items-center justify-center text-center"
                    >
                      <span>View details</span>
                    </Link>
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setInquiryCourse(null)}
        >
          <div 
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4 border border-slate-100 relative animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setInquiryCourse(null)}
              className="absolute top-2.5 right-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Close course admission modal"
            >
              <X size={20} />
            </button>

            {/* Modal Header */}
            <div className="flex items-start gap-3 pr-10">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0 font-bold">
                <GraduationCap size={22} />
              </div>
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full mb-1">
                  <ShieldCheck size={12} />
                  <span>Verified Institute Admission</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 leading-snug line-clamp-2">
                  {formatTitleCase(inquiryCourse.title)}
                </h3>
              </div>
            </div>

            {/* Quick Specs Badges */}
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 grid grid-cols-3 gap-2 text-center">
              <div>
                <span className="block text-xs text-slate-500 font-semibold">Duration</span>
                <span className="text-xs font-bold text-slate-900">{inquiryCourse.duration}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-500 font-semibold">Modules</span>
                <span className="text-xs font-bold text-slate-900">{pluralize(inquiryCourse.modules, "module")}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-500 font-semibold">Fee</span>
                <span className="text-xs font-black text-blue-600">{inquiryCourse.price}</span>
              </div>
            </div>

            {/* Admission Guidance Notice */}
            <div className="text-xs text-slate-700 bg-amber-50/70 border border-amber-200/70 rounded-xl p-3 space-y-1">
              <p className="font-bold text-amber-900 text-xs">
                Direct Institute Admission Notice
              </p>
              <p className="text-xs text-amber-900/90 leading-relaxed">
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
                  <Phone size={14} className="text-slate-600" />
                  <span>Call institute</span>
                </a>

                <Link
                  href={`/curriculum?course=${inquiryCourse.id}&tab=syllabus`}
                  onClick={() => setInquiryCourse(null)}
                  className="btn-app-secondary w-full bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-700 flex items-center justify-center gap-1.5 text-xs"
                >
                  <BookOpen size={14} className="text-blue-600" />
                  <span>View syllabus</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
