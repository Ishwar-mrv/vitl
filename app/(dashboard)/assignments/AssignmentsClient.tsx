"use client";

import { useState, useEffect, useMemo } from "react";
import { 
  PenTool, 
  FileUp,
  BookOpen,
  X,
  Calendar,
  Info,
  CheckCircle2,
  Upload,
  Loader2,
  Clock,
  Zap,
  FolderCode,
  ExternalLink,
  ArrowLeft,
  FileText,
  Search,
  Target,
  FileSpreadsheet,
  Presentation
} from "lucide-react";
import { createClient as createPublicSupabaseClient } from "@/lib/supabase-browser";
import { notifyAdminOnSubmission } from "@/app/actions/submissions";
import { ProgressBar, EmptyState, InlineFeedback } from "@/components/ui/MobilePrimitives";
import { formatTitleCase, formatRelativeDate, pluralize } from "@/lib/ui-helpers";

const getCategoryConfig = (category: string = "") => {
  const cat = category.toLowerCase().trim();
  switch (cat) {
    case "excel":
    case "sheets":
      return {
        label: "EXCEL",
        Icon: FileSpreadsheet,
        badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
        iconCls: "bg-emerald-50 text-emerald-600 border-emerald-200/70",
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
      return {
        label: "PPT",
        Icon: Presentation,
        badgeCls: "bg-orange-50 text-orange-700 border-orange-200/70",
        iconCls: "bg-orange-50 text-orange-600 border-orange-200/70",
      };
    case "onenote":
      return {
        label: "ONENOTE",
        Icon: BookOpen,
        badgeCls: "bg-purple-50 text-purple-700 border-purple-200/70",
        iconCls: "bg-purple-50 text-purple-600 border-purple-200/70",
      };
    default:
      return {
        label: cat.toUpperCase() || "PROJECT",
        Icon: FolderCode,
        badgeCls: "bg-indigo-50 text-indigo-700 border-indigo-200/70",
        iconCls: "bg-indigo-50 text-indigo-600 border-indigo-200/70",
      };
  }
};

const getCategoryColor = (category: string) => {
  return getCategoryConfig(category).badgeCls;
};

const getProgress = (task: any, submission: any) => {
  if (!submission) return 0;
  if (submission.status === "submitted" || submission.status === "graded") return 100;
  
  // If it's a draft, calculate based on filled content
  let notesFilled = false;
  let filesFilled = false;
  let linksFilled = false;

  if (submission.content_url) {
    try {
      const parsed = JSON.parse(submission.content_url);
      if (parsed.notes && parsed.notes.trim()) notesFilled = true;
      if (parsed.files && parsed.files.length > 0) filesFilled = true;
      if (parsed.links && parsed.links.length > 0) linksFilled = true;
    } catch (e) {
      // Fallback for legacy plain URL submissions
      linksFilled = true;
    }
  }

  let progress = 10; // Base progress for starting a draft
  if (notesFilled) progress += 30;
  if (filesFilled) progress += 40;
  if (linksFilled) progress += 30;
  
  return Math.min(90, progress);
};

const checkAtRisk = (task: any, submission: any, dueDate: Date | null) => {
  if (submission && submission.status === "submitted") return false;
  if (dueDate) {
    const now = new Date();
    const diffTime = dueDate.getTime() - now.getTime();
    const diffDays = diffTime / (1000 * 60 * 60 * 24);
    if (diffDays < 2 && diffDays >= 0) return true;
  }
  return false;
};

export default function AssignmentsClient({ 
  initialAssignments, 
  initialSubmissions, 
  studentId 
}: { 
  initialAssignments: any[], 
  initialSubmissions: any[], 
  studentId: string 
}) {
  const [selectedCourse, setSelectedCourse] = useState("all");
  const [isSubmittingModal, setIsSubmittingModal] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [activeAssignment, setActiveAssignment] = useState<any>(null);
  const [submissions, setSubmissions] = useState<any[]>(initialSubmissions);
  const [mounted, setMounted] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Custom states for Rich Submission
  const [submissionNotes, setSubmissionNotes] = useState("");
  const [deliverables, setDeliverables] = useState<any[]>([]);
  const [linksList, setLinksList] = useState<string[]>([]);
  const [linkInput, setLinkInput] = useState("");
  const [modalFeedback, setModalFeedback] = useState<{ message: string; type: "error" | "success" } | null>(null);
  const [pageFeedback, setPageFeedback] = useState<{ message: string; type: "error" | "success" } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setSubmissions(initialSubmissions);
  }, [initialSubmissions]);

  const supabase = createPublicSupabaseClient();

  const getSubmission = (item: any) => {
    if (item.source === "lesson") {
      return submissions.find(s => s.lesson_id === item.id);
    }
    return submissions.find(s => s.assignment_id === item.id);
  };

  const categoriesList = useMemo(() => {
    const unique = new Set<string>();
    initialAssignments.forEach((a) => {
      const cat = a.category || "Project";
      if (cat) unique.add(cat);
    });
    return Array.from(unique);
  }, [initialAssignments]);

  const stats = useMemo(() => {
    const total = initialAssignments.length;
    let completed = 0;
    initialAssignments.forEach(a => {
      const sub = getSubmission(a);
      if (sub?.status === "submitted" || sub?.status === "graded") completed++;
    });
    return {
      total,
      completed,
      pending: total - completed
    };
  }, [initialAssignments, submissions]);

  const filteredAssignments = useMemo(() => {
    let result = [...initialAssignments];

    // Filter by Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(a => {
        const titleMatch = (a.title || "").toLowerCase().includes(q);
        const catMatch = (a.category || "").toLowerCase().includes(q);
        return titleMatch || catMatch;
      });
    }

    // Filter by Category
    if (categoryFilter !== "all") {
      result = result.filter(a => {
        const cat = a.category || "Project";
        return cat.toLowerCase() === categoryFilter.toLowerCase();
      });
    }

    // Filter by Status
    if (statusFilter !== "all") {
      result = result.filter(a => {
        const sub = getSubmission(a);
        if (statusFilter === "pending") {
          return !sub || sub.status === "draft";
        }
        return sub?.status === statusFilter;
      });
    }

    // Sort: push submitted/graded to the bottom
    return result.sort((a, b) => {
      const subA = getSubmission(a);
      const subB = getSubmission(b);
      const isSubA = subA?.status === "submitted" || subA?.status === "graded";
      const isSubB = subB?.status === "submitted" || subB?.status === "graded";
      
      if (isSubA && !isSubB) return 1;
      if (!isSubA && isSubB) return -1;
      return 0;
    });
  }, [initialAssignments, submissions, statusFilter, categoryFilter, searchQuery]);

  if (!mounted) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4 bg-white rounded-3xl border border-slate-100 shadow-sm">
        <Loader2 className="animate-spin text-indigo-600" size={32} />
        <p className="text-slate-500 font-black text-xs uppercase tracking-widest">Loading Projects...</p>
      </div>
    );
  }

  const handleOpenSubmission = (assignment: any) => {
    setActiveAssignment(assignment);
    const existing = getSubmission(assignment);
    
    let parsedContent = null;
    if (existing?.content_url) {
      try {
        parsedContent = JSON.parse(existing.content_url);
      } catch (e) {
        parsedContent = {
          notes: "",
          files: [],
          links: [existing.content_url]
        };
      }
    }

    setSubmissionNotes(parsedContent?.notes || "");
    setDeliverables(parsedContent?.files || []);
    setLinksList(parsedContent?.links || []);
    setLinkInput("");
    setModalFeedback(null);
    setIsSubmittingModal(true);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach(file => {
      const fileSizeMB = (file.size / (1024 * 1024)).toFixed(1);
      const newFile = {
        name: file.name,
        size: `${fileSizeMB} MB`,
        url: "#"
      };
      setDeliverables(prev => [...prev, newFile]);
    });
  };

  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkInput) return;
    let formattedLink = linkInput.trim();
    if (!/^https?:\/\//i.test(formattedLink)) {
      formattedLink = `https://${formattedLink}`;
    }
    setLinksList(prev => [...prev, formattedLink]);
    setLinkInput("");
  };

  const handleRemoveLink = (index: number) => {
    setLinksList(prev => prev.filter((_, i) => i !== index));
  };

  const handleRemoveFile = (index: number) => {
    setDeliverables(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmitData = async (status: "draft" | "submitted") => {
    setIsUploading(true);

    let finalLinks = [...linksList];
    if (linkInput.trim()) {
      let formattedLink = linkInput.trim();
      if (!/^https?:\/\//i.test(formattedLink)) {
        formattedLink = `https://${formattedLink}`;
      }
      finalLinks.push(formattedLink);
      setLinksList(finalLinks);
      setLinkInput("");
    }

    if (finalLinks.length === 0) {
      setModalFeedback({
        type: "error",
        message: "Please add at least one URL link before saving or submitting.",
      });
      setIsUploading(false);
      return;
    }

    const submissionPayload = {
      notes: submissionNotes,
      files: deliverables,
      links: finalLinks
    };

    const contentString = JSON.stringify(submissionPayload);

    try {
      const record = {
        student_id: studentId,
        content_url: contentString,
        status: status
      };

      if (activeAssignment.source === "lesson") {
        const { error } = await supabase
          .from("submissions")
          .upsert([{
            lesson_id: activeAssignment.id,
            ...record
          }], { onConflict: "lesson_id,student_id" });
        if (error) throw error;
        setSubmissions(prev => [
          ...prev.filter(s => s.lesson_id !== activeAssignment.id),
          { lesson_id: activeAssignment.id, student_id: studentId, content_url: contentString, status }
        ]);
      } else {
        const { error } = await supabase
          .from("submissions")
          .upsert([{
            assignment_id: activeAssignment.id,
            ...record
          }], { onConflict: "assignment_id,student_id" });
        if (error) throw error;
        setSubmissions(prev => [
          ...prev.filter(s => s.assignment_id !== activeAssignment.id),
          { assignment_id: activeAssignment.id, student_id: studentId, content_url: contentString, status }
        ]);
      }

      // Notify Admins
      try {
        notifyAdminOnSubmission({
          studentId,
          assignmentTitle: activeAssignment.title || "Project",
          assignmentId: activeAssignment.source !== "lesson" ? activeAssignment.id : undefined,
          lessonId: activeAssignment.source === "lesson" ? activeAssignment.id : undefined,
        });
      } catch (notifyErr) {
        console.warn("Could not dispatch admin notification:", notifyErr);
      }

      setPageFeedback({
        type: "success",
        message: status === "draft" ? "Draft saved successfully." : "Project submitted successfully.",
      });
      setIsSubmittingModal(false);
    } catch (err) {
      console.error("Error submitting assignment:", err);
      setModalFeedback({
        type: "error",
        message: "Failed to save submission. Please check your connection and retry.",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const getCourseTitle = (item: any) => {
    if (item.source === "lesson") {
      return item.enrollmentBatch || "My Course";
    }
    return item.courses?.title || "";
  };

  const getCourseName = (item: any) => item.courses?.title || item.enrollmentBatch || "My Course";

  const getDueDate = (item: any) => {
    if (item.source === "lesson") {
      if (item.schedule?.date) {
        return new Date(`${item.schedule.date}T${item.schedule.end_time || "23:59:00"}`);
      }
      return null;
    }
    return item.due_date ? new Date(item.due_date) : null;
  };

  const isLiveNow = (item: any) => {
    if (item.source !== "lesson" || !item.schedule) return false;
    const startDate = new Date(`${item.schedule.date}T${item.schedule.start_time || "00:00:00"}`);
    const endDate = item.schedule.end_time
      ? new Date(`${item.schedule.date}T${item.schedule.end_time}`)
      : null;
    const now = new Date();
    if (endDate) return now >= startDate && now <= endDate;
    return now >= startDate;
  };

  const coursesList = Array.from(new Set(initialAssignments.map(a => getCourseName(a)))).filter(Boolean);

  return (
    <div className="space-y-4">
      {pageFeedback && (
        <InlineFeedback
          type={pageFeedback.type}
          message={pageFeedback.message}
          onDismiss={() => setPageFeedback(null)}
        />
      )}

      {/* 3-Column Compact Stat Bar */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="bg-white rounded-xl p-3 border border-slate-200/80 shadow-2xs flex items-center gap-2.5 min-h-[56px]">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100/60 flex items-center justify-center shrink-0">
            <Target size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-600 font-semibold leading-none truncate">Total</p>
            <p className="text-base sm:text-lg font-bold text-slate-900 leading-tight mt-0.5">{stats.total}</p>
          </div>
        </div>

        <div className="bg-white rounded-xl p-3 border border-slate-200/80 shadow-2xs flex items-center gap-2.5 min-h-[56px]">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100/60 flex items-center justify-center shrink-0">
            <CheckCircle2 size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-600 font-semibold leading-none truncate">Done</p>
            <p className="text-base sm:text-lg font-bold text-slate-900 leading-tight mt-0.5">{stats.completed}</p>
          </div>
        </div>

        <div className="bg-white rounded-xl p-3 border border-slate-200/80 shadow-2xs flex items-center gap-2.5 min-h-[56px]">
          <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 border border-amber-100/60 flex items-center justify-center shrink-0">
            <Clock size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-600 font-semibold leading-none truncate">Pending</p>
            <p className="text-base sm:text-lg font-bold text-slate-900 leading-tight mt-0.5">{stats.pending}</p>
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="space-y-2">
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects, tasks..."
            className="w-full pl-10 pr-11 py-2.5 min-h-[44px] text-sm bg-white rounded-xl border border-slate-200/80 focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 text-slate-800 placeholder-slate-500 transition-colors shadow-2xs touch-manipulation"
          />
          {searchQuery && (
            <button 
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer"
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Filter Pills (>=44px tap targets) */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1 touch-manipulation">
            {[
              { id: "all", label: `All (${initialAssignments.length})` },
              { id: "pending", label: "Pending" },
              { id: "draft", label: "Draft" },
              { id: "submitted", label: "Submitted" },
              { id: "graded", label: "Graded" }
            ].map(status => (
              <button
                type="button"
                key={status.id}
                onClick={() => setStatusFilter(status.id)}
                className={`shrink-0 min-h-[44px] px-3.5 rounded-xl text-xs font-bold transition-colors touch-manipulation cursor-pointer ${
                  statusFilter === status.id
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/80"
                }`}
              >
                {status.label}
              </button>
            ))}
          </div>

          {categoriesList.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1 touch-manipulation">
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className={`shrink-0 min-h-[44px] px-3.5 rounded-xl text-xs font-bold transition-colors touch-manipulation cursor-pointer ${
                  categoryFilter === "all"
                    ? "bg-indigo-600 text-white shadow-2xs"
                    : "bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/80"
                }`}
              >
                All categories
              </button>
              {categoriesList.map(cat => (
                <button
                  type="button"
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`shrink-0 min-h-[44px] px-3.5 rounded-xl text-xs font-bold transition-colors touch-manipulation cursor-pointer ${
                    categoryFilter === cat
                      ? "bg-indigo-600 text-white shadow-2xs"
                      : "bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/80"
                  }`}
                >
                  {formatTitleCase(cat)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Projects List */}
      {!filteredAssignments || filteredAssignments.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={24} className="text-indigo-600" />}
          title="No projects found"
          description={searchQuery || statusFilter !== "all" || categoryFilter !== "all"
            ? "Try changing your search or filter options."
            : "No projects available for your enrolled courses."}
          actionLabel={searchQuery || statusFilter !== "all" || categoryFilter !== "all" ? "Clear filters" : "Explore curriculum"}
          actionHref={searchQuery || statusFilter !== "all" || categoryFilter !== "all" ? undefined : "/curriculum"}
          onAction={searchQuery || statusFilter !== "all" || categoryFilter !== "all"
            ? () => { setSearchQuery(""); setStatusFilter("all"); setCategoryFilter("all"); }
            : undefined}
        />
      ) : (
        <div className="space-y-2.5">
          {filteredAssignments.map((task: any) => {
            const submission = getSubmission(task);
            const dueDate = getDueDate(task);
            const isProject = (task.lesson_type || task.type || "").toLowerCase() === "project";

            const dueDateStr = dueDate ? formatRelativeDate(dueDate) : "No deadline";

            const progress = getProgress(task, submission);
            const atRisk = checkAtRisk(task, submission, dueDate);
            const categoryLabel = task.category || (isProject ? "Project" : "Assignment");
            const config = getCategoryConfig(categoryLabel);
            const { Icon } = config;
            const hasExternalLink = task.description && (task.description.startsWith("http://") || task.description.startsWith("https://"));

            const isSubmitted = submission?.status === "submitted";
            const isGraded = submission?.status === "graded";
            const isDraft = submission?.status === "draft";

            return (
              <div 
                key={task.id} 
                onClick={() => handleOpenSubmission(task)}
                className="w-full min-w-0 bg-white rounded-xl border border-slate-200/80 hover:border-indigo-300 hover:shadow-2xs transition-colors p-3.5 flex items-center justify-between gap-3 cursor-pointer group touch-manipulation"
              >
                {/* Left: Icon */}
                <div className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center border ${config.iconCls}`}>
                  <Icon size={18} />
                </div>

                {/* Middle: Title, Course subtext & Progress */}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <h4 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-indigo-600 transition-colors">
                      {formatTitleCase(task.title)}
                    </h4>
                    {(isSubmitted || isGraded) && (
                      <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200/70 shrink-0 mt-0.5">
                        <CheckCircle2 size={11} />
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 font-medium truncate">
                    {formatTitleCase(getCourseName(task))}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 font-medium">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold border leading-none shrink-0 ${config.badgeCls}`}>
                      {config.label}
                    </span>
                    <span className={`flex items-center gap-1 shrink-0 ${atRisk ? 'text-rose-700 font-bold' : 'text-slate-600'}`}>
                      <Calendar size={12} /> {dueDateStr}
                    </span>
                    {(isGraded || isSubmitted || isDraft) && (
                      <span className={`font-bold ${isGraded ? 'text-indigo-700' : isSubmitted ? 'text-emerald-700' : 'text-amber-700'}`}>
                        • {isGraded ? `Graded (${submission.score || 'Done'})` : isSubmitted ? 'Submitted' : 'Draft'}
                      </span>
                    )}
                  </div>

                  <div className="pt-1 max-w-[240px]">
                    <ProgressBar
                      value={progress}
                      label={`${progress}% completed`}
                      barClassName={isGraded || isSubmitted ? "bg-emerald-600" : isDraft ? "bg-amber-500" : "bg-indigo-600"}
                    />
                  </div>
                </div>

                {/* Right: Actions (>= 44px tap targets) */}
                <div 
                  className="shrink-0 flex items-center gap-2" 
                  onClick={(e) => e.stopPropagation()}
                >
                  {hasExternalLink && (
                    <a
                      href={task.description}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200/80 text-slate-600 hover:bg-slate-50 flex items-center justify-center transition-colors shadow-2xs"
                      title="Open project resource"
                      aria-label="Open project resource"
                    >
                      <ExternalLink size={16} />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenSubmission(task)}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold flex items-center justify-center transition-colors shadow-2xs touch-manipulation cursor-pointer ${
                      isGraded || isSubmitted
                        ? "bg-slate-900 hover:bg-slate-800 text-white"
                        : isDraft
                          ? "bg-amber-600 hover:bg-amber-700 text-white"
                          : "bg-indigo-600 hover:bg-indigo-700 text-white"
                    }`}
                  >
                    {isGraded ? "View grade" : isSubmitted ? "Review work" : isDraft ? "Edit draft" : "Submit task"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Submission Modal */}
      {isSubmittingModal && activeAssignment && (() => {
        const isFinalized = getSubmission(activeAssignment)?.status === "submitted" || getSubmission(activeAssignment)?.status === "graded";

        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
            <div className="bg-slate-50 w-full h-[92dvh] sm:h-auto sm:max-h-[90vh] sm:max-w-xl overflow-hidden rounded-t-[1.75rem] sm:rounded-[2rem] border-0 sm:border border-slate-100 shadow-2xl flex flex-col">
              
              {/* Header */}
              <div className="px-4 sm:px-6 py-3 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
                <button 
                  type="button"
                  onClick={() => setIsSubmittingModal(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                  aria-label="Back to projects"
                >
                  <ArrowLeft size={18} className="text-slate-800" />
                </button>
                <h3 className="font-bold text-slate-900 text-base sm:text-lg truncate px-2">
                  Submit project
                </h3>
                <button
                  type="button"
                  onClick={() => setIsSubmittingModal(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-slate-100 rounded-xl transition-colors text-slate-500 hover:text-slate-700 cursor-pointer"
                  aria-label="Close submission modal"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Scrollable Content Area */}
              <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto flex-1 custom-scrollbar text-left">
                {modalFeedback && (
                  <InlineFeedback
                    type={modalFeedback.type}
                    message={modalFeedback.message}
                    onDismiss={() => setModalFeedback(null)}
                  />
                )}

                {/* Project Summary Card */}
                <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-2xs flex items-center gap-3.5">
                  <div className="w-11 h-11 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0">
                    <FolderCode size={22} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-600">Project summary</p>
                    <h4 className="font-bold text-slate-900 text-sm sm:text-base leading-snug line-clamp-2">
                      {formatTitleCase(activeAssignment.title)}
                    </h4>
                    <p className="text-xs font-medium text-slate-600 mt-0.5 truncate">
                      Due: {getDueDate(activeAssignment) ? formatRelativeDate(getDueDate(activeAssignment), { includeYear: true }) : "No deadline"} • {formatTitleCase(getCourseName(activeAssignment))}
                    </p>
                  </div>
                </div>

                {/* Submission Notes */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 block">
                    Submission notes
                  </label>
                  <textarea
                    disabled={isFinalized}
                    value={submissionNotes}
                    onChange={(e) => setSubmissionNotes(e.target.value)}
                    placeholder="Add comments or context for your teacher..."
                    className="w-full h-24 sm:h-32 p-3.5 bg-white border border-slate-200 rounded-xl outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600/20 transition-colors text-sm font-medium text-slate-800 placeholder-slate-500 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>

                {/* Deliverables */}
                <div className="space-y-2.5">
                  <label className="text-xs font-bold text-slate-700 block">
                    Deliverables
                  </label>
                  
                  {deliverables.length > 0 && (
                    <div className="space-y-2">
                      {deliverables.map((file, idx) => (
                        <div key={idx} className="bg-white px-3.5 py-2.5 rounded-xl border border-slate-200/70 shadow-2xs flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center shrink-0">
                              <FileUp size={17} />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-800 text-sm leading-tight truncate">
                                {file.name}
                              </p>
                              <p className="text-xs font-medium text-slate-600">
                                {file.size}
                              </p>
                            </div>
                          </div>
                          {!isFinalized && (
                            <button
                              type="button"
                              onClick={() => handleRemoveFile(idx)}
                              aria-label={`Remove file ${file.name}`}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-slate-100 rounded-xl transition-colors text-slate-500 hover:text-slate-700 cursor-pointer"
                            >
                              <X size={16} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {!isFinalized && (
                    <label htmlFor="file-upload-input" className="border-2 border-dashed border-blue-200 bg-blue-50/20 hover:bg-blue-50/50 rounded-xl p-5 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors hover:border-blue-400 select-none touch-manipulation min-h-[88px]">
                      <FileUp size={22} className="text-blue-600" />
                      <span className="text-xs font-bold text-blue-700">Tap to upload files</span>
                      <input
                        type="file"
                        id="file-upload-input"
                        className="hidden"
                        multiple
                        onChange={handleFileUpload}
                      />
                    </label>
                  )}
                </div>

                {/* Add Link Section */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 block">
                    Project URL link
                  </label>
                  {!isFinalized && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={linkInput}
                        onChange={(e) => setLinkInput(e.target.value)}
                        placeholder="https://github.com/..."
                        className="flex-1 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:border-blue-600 transition-colors text-sm font-medium text-slate-800 placeholder-slate-500 min-h-[44px]"
                      />
                      <button
                        type="button"
                        onClick={handleAddLink}
                        className="btn-app-primary px-4 text-xs shrink-0"
                      >
                        Add link
                      </button>
                    </div>
                  )}

                  {linksList.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {linksList.map((link, idx) => (
                        <div key={idx} className="bg-slate-100/80 px-3.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs">
                          <a
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-700 hover:underline font-semibold truncate flex-1 flex items-center gap-1.5 min-h-[36px]"
                          >
                            <ExternalLink size={14} className="shrink-0" />
                            <span className="truncate">{link}</span>
                          </a>
                          {!isFinalized && (
                            <button
                              type="button"
                              onClick={() => handleRemoveLink(idx)}
                              aria-label="Remove link"
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-slate-200 rounded-lg text-slate-500 hover:text-slate-700 transition-colors cursor-pointer"
                            >
                              <X size={15} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>

              {/* Bottom Actions Bar */}
              <div className="px-4 sm:px-6 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4 bg-white border-t border-slate-200 flex gap-3 shrink-0">
                {!isFinalized ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSubmitData("draft")}
                      disabled={isUploading}
                      className="btn-app-secondary flex-1 text-xs sm:text-sm border-blue-600 text-blue-600"
                    >
                      Save draft
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSubmitData("submitted")}
                      disabled={isUploading}
                      className="btn-app-primary flex-1 text-xs sm:text-sm"
                    >
                      {isUploading && <Loader2 className="animate-spin" size={16} />}
                      {isUploading ? "Submitting..." : "Submit project"}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="w-full min-h-[44px] py-2.5 bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-1.5 cursor-not-allowed"
                  >
                    <CheckCircle2 size={16} />
                    {getSubmission(activeAssignment)?.status === "graded" ? "Project graded" : "Project submitted"}
                  </button>
                )}
              </div>

            </div>
          </div>
        );
      })()}
    </div>
  );
}
