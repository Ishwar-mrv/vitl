"use client";

import { useState, useRef, useEffect, useMemo, memo } from "react";
import { X, Video, ExternalLink, FileText, BookOpen, Clock, Tv, CheckCircle2, HelpCircle, XCircle, Award, RotateCcw, Upload, Loader2, FileUp, Check, ChevronLeft, ChevronRight, ShieldAlert, ZoomIn, ZoomOut, WifiOff, ListOrdered } from "lucide-react";
import Link from "next/link";
import { safeCopyToClipboard, safeClearClipboard } from "@/lib/utils";
import { enhanceCodeBlocks, renderHighlightedHtml } from "@/lib/codeHighlighter";
import { calculateReadingStats } from "@/lib/readingTime";
import { InlineFeedback, ProgressBar } from "@/components/ui/MobilePrimitives";

interface MCQQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export function parseScore(score: any, totalQuestions = 0): { correct: number; total: number; percentage: number; display: string } | null {
  if (score === null || score === undefined || score === "") return null;

  if (typeof score === "number") {
    const total = totalQuestions > 0 ? totalQuestions : score;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    return {
      correct: score,
      total,
      percentage: pct,
      display: totalQuestions > 0 ? `${score}/${totalQuestions}` : `${score}`
    };
  }

  if (typeof score === "string") {
    if (score.includes("/")) {
      const parts = score.split("/");
      const correct = parseInt(parts[0], 10) || 0;
      const total = parseInt(parts[1], 10) || totalQuestions || 0;
      const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
      return {
        correct,
        total,
        percentage: pct,
        display: score
      };
    }
    const num = parseFloat(score);
    if (!isNaN(num)) {
      const total = totalQuestions > 0 ? totalQuestions : num;
      const pct = total > 0 ? Math.round((num / total) * 100) : 0;
      return {
        correct: num,
        total,
        percentage: pct,
        display: totalQuestions > 0 ? `${num}/${totalQuestions}` : `${num}`
      };
    }
    return {
      correct: 0,
      total: totalQuestions,
      percentage: 0,
      display: score
    };
  }

  return null;
}

interface LessonViewerProps {
  lesson: any;
  isFullScreen: boolean;
  onClose: () => void;
  userProgress: string[];
  toggleCompletion: (id: string, status: boolean) => void;
  initialTests: any[];
  initialMaterials: any[];
  currentSchedules: any[];
  now: Date;
  studentId: string;
  isLoadingContent?: boolean;
  contentError?: string | null;
  onRetryLoad?: () => void;
}

const MemoizedRichContent = memo(function MemoizedRichContent({ html }: { html: string }) {
  return (
    <div
      dangerouslySetInnerHTML={{ __html: html }}
      className="rich-content w-full min-w-0 overflow-x-clip"
    />
  );
});

function LessonDataLoadingCard() {
  const [percent, setPercent] = useState(12);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      const sec = Math.floor((Date.now() - start) / 1000);
      setElapsedSec(sec);
      setPercent((prev) => {
        if (prev >= 94) return 94;
        const step = prev < 45 ? 11 : prev < 75 ? 6 : 2;
        return Math.min(94, prev + step);
      });
    }, 220);
    return () => window.clearInterval(timer);
  }, []);

  const etaLabel =
    elapsedSec < 2
      ? "Usually takes 1–2 sec"
      : elapsedSec < 5
        ? `Fetching notes... (${elapsedSec}s)`
        : `Slow network — still loading (${elapsedSec}s)`;

  return (
    <div className="space-y-4 py-4" aria-label="Loading topic content">
      <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 size={15} className="animate-spin text-blue-600 shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
              Loading topic data...
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-xs font-extrabold tabular-nums shrink-0">
            {percent}%
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-blue-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-200 ease-out"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="text-[11px] font-medium text-slate-600">{etaLabel}</p>
      </div>

      <div className="space-y-4 skeleton-wave">
        <div className="h-5 w-40 bg-slate-200 rounded-lg" />
        <div className="h-4 w-3/4 bg-slate-100 rounded-md" />
        <div className="h-44 sm:h-60 w-full bg-slate-100 rounded-2xl border border-slate-200/70" />
        <div className="space-y-2.5 pt-2">
          <div className="h-4 w-full bg-slate-100 rounded" />
          <div className="h-4 w-11/12 bg-slate-100 rounded" />
        </div>
      </div>
    </div>
  );
}

export default function LessonViewer({ 
  lesson, 
  isFullScreen, 
  onClose, 
  userProgress, 
  toggleCompletion,
  initialTests,
  initialMaterials,
  currentSchedules,
  now,
  studentId,
  isLoadingContent = false,
  contentError = null,
  onRetryLoad,
}: LessonViewerProps) {
  const lessonType = (lesson?.lesson_type || lesson?.type || 'video').toLowerCase();
  const [theaterMode, setTheaterMode] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(16); // Default 16px (100%)
  const [headings, setHeadings] = useState<{ id: string; text: string; level: number; domIndex: number }[]>([]);
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);
  const tocScrollRef = useRef<HTMLDivElement>(null);
  const railContainerRef = useRef<HTMLDivElement>(null);
  const trackFillRef = useRef<HTMLDivElement>(null);
  const activePillRef = useRef<HTMLDivElement>(null);
  const headingsRef = useRef<{ id: string; text: string; level: number; domIndex: number }[]>([]);

  // Pre-render syntax highlighting, macOS header, and copy button directly into HTML
  const highlightedContent = useMemo(() => {
    if (!lesson?.notes_content) return '';
    return renderHighlightedHtml(lesson.notes_content);
  }, [lesson?.notes_content]);

  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 2, 28));
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 2, 12));

  // Pinch-to-zoom logic via non-passive native touch event listeners
  const articleRef = useRef<HTMLElement | null>(null);
  const zoomLevelRef = useRef(zoomLevel);

  useEffect(() => {
    zoomLevelRef.current = zoomLevel;
  }, [zoomLevel]);

  useEffect(() => {
    const article = articleRef.current;
    if (!article) return;

    let startDist = 0;
    let baseZoom = zoomLevelRef.current;
    let isPinching = false;

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && startDist > 0) {
        if (e.cancelable) e.preventDefault();
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const ratio = dist / startDist;
        const newZoom = Math.min(28, Math.max(12, Math.round(baseZoom * ratio)));
        setZoomLevel(newZoom);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        startDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        baseZoom = zoomLevelRef.current;
        if (!isPinching) {
          isPinching = true;
          article.addEventListener('touchmove', onTouchMove, { passive: false });
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        startDist = 0;
        if (isPinching) {
          isPinching = false;
          article.removeEventListener('touchmove', onTouchMove);
        }
      }
    };

    article.addEventListener('touchstart', onTouchStart, { passive: true });
    article.addEventListener('touchend', onTouchEnd, { passive: true });
    article.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      article.removeEventListener('touchstart', onTouchStart);
      article.removeEventListener('touchmove', onTouchMove);
      article.removeEventListener('touchend', onTouchEnd);
      article.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [lesson?.id, lesson?.notes_content]);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [isScreenShielded, setIsScreenShielded] = useState(false);
  const [showExitWarning, setShowExitWarning] = useState(false);
  const [showReviewQuestions, setShowReviewQuestions] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  const [submission, setSubmission] = useState<any>(null);
  const [loadingSubmission, setLoadingSubmission] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [subUrl, setSubUrl] = useState("");
  const [feedback, setFeedback] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  useEffect(() => {
    setSelectedAnswers({});
    setShowExitWarning(false);
    setShowReviewQuestions(true);
  }, [lesson?.id]);

  const handleAttemptClose = () => {
    if (lessonType === 'mcq' && !submission && Object.keys(selectedAnswers).length > 0) {
      setShowExitWarning(true);
    } else {
      onClose();
    }
  };

  // Browser refresh / tab close warning before submitting quiz
  useEffect(() => {
    if (lessonType !== 'mcq' || submission || Object.keys(selectedAnswers).length === 0) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [lessonType, submission, selectedAnswers]);

  // Prevent background scrolling on mount and restore on unmount
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);



  // Anti-Screenshot & Copy Protection for Quiz / MCQ lessons (Silent)
  useEffect(() => {
    if (lessonType !== 'mcq' && lessonType !== 'quiz') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // PrintScreen / PrtScn key or Snipping Tool shortcut
      if (
        e.key === 'PrintScreen' || 
        e.code === 'PrintScreen' || 
        ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === 'S' || e.key === 's' || e.key === '3' || e.key === '4' || e.key === '5'))
      ) {
        e.preventDefault();
        safeClearClipboard();
        onClose();
      }

      // Print shortcut (Ctrl + P)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        onClose();
      }

      // DevTools shortcuts (F12 or Ctrl + Shift + I)
      if (e.key === 'F12' || ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'I' || e.key === 'i' || e.key === 'C' || e.key === 'c'))) {
        e.preventDefault();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') {
        safeClearClipboard();
        onClose();
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handleCopyCut = (e: ClipboardEvent) => {
      e.preventDefault();
    };

    const handleBlur = () => {
      setIsScreenShielded(true);
    };

    const handleFocus = () => {
      setIsScreenShielded(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('copy', handleCopyCut);
    window.addEventListener('cut', handleCopyCut);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('copy', handleCopyCut);
      window.removeEventListener('cut', handleCopyCut);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, [lessonType, onClose]);

  const getHeadingDomNodes = () => {
    const article = articleRef.current;
    if (!article) return [] as HTMLElement[];
    return (Array.from(article.querySelectorAll('h1, h2, h3, h4, h5')) as HTMLElement[]).filter(
      (node) => (node.textContent || '').replace(/\s+/g, ' ').trim().length > 0
    );
  };

  const updateTimelineVisuals = (
    activeIdx: number,
    sectionProgress: number
  ) => {
    const rail = railContainerRef.current;
    const fill = trackFillRef.current;
    if (!rail || !fill) return;

    const buttons = Array.from(rail.querySelectorAll('button[data-heading-id]')) as HTMLElement[];
    if (buttons.length === 0) return;

    const getDotY = (btn: HTMLElement) => {
      const dot = btn.querySelector('[data-dot="true"]') as HTMLElement | null;
      return btn.offsetTop + (dot ? dot.offsetTop + dot.offsetHeight / 2 : btn.offsetHeight / 2);
    };

    const firstY = getDotY(buttons[0]);
    const lastY = getDotY(buttons[buttons.length - 1]);
    const totalSpan = Math.max(1, lastY - firstY);

    const clampedIdx = Math.min(Math.max(0, activeIdx), buttons.length - 1);
    const currY = getDotY(buttons[clampedIdx]);
    const nextY = clampedIdx < buttons.length - 1 ? getDotY(buttons[clampedIdx + 1]) : lastY;
    const targetY = currY + Math.min(1, Math.max(0, sectionProgress)) * (nextY - currY);
    const scaleRatio = buttons.length <= 1 ? 1 : Math.min(1, Math.max(0, (targetY - firstY) / totalSpan));

    fill.style.transform = `scaleY(${scaleRatio.toFixed(4)})`;

    const pill = activePillRef.current;
    const activeBtn = buttons[clampedIdx];
    if (pill && activeBtn) {
      pill.style.transform = `translateY(${activeBtn.offsetTop}px)`;
      pill.style.height = `${activeBtn.offsetHeight}px`;
      pill.style.opacity = '1';
    }
  };

  const syncScrollTracking = () => {
    const container = scrollRef.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const totalScroll = scrollHeight - clientHeight;
    if (totalScroll > 0) {
      setScrollProgress((scrollTop / totalScroll) * 100);
    } else {
      setScrollProgress(0);
    }

    const currentHeadings = headingsRef.current;
    if (currentHeadings.length === 0) return;

    const domNodes = getHeadingDomNodes();
    if (domNodes.length === 0) return;

    const containerTop = container.getBoundingClientRect().top;
    const isAtBottom = totalScroll > 0 && scrollHeight - scrollTop - clientHeight <= 24;

    if (isAtBottom) {
      const lastIdx = currentHeadings.length - 1;
      setActiveHeadingId((prev) => (prev === currentHeadings[lastIdx].id ? prev : currentHeadings[lastIdx].id));
      updateTimelineVisuals(lastIdx, 1);
      return;
    }

    const activeThreshold = Math.max(150, Math.round(clientHeight * 0.25));
    let activeIdx = 0;

    for (let i = 0; i < currentHeadings.length; i++) {
      const h = currentHeadings[i];
      const el = domNodes[h.domIndex] || document.getElementById(h.id);
      if (!el) continue;

      const offsetFromTop = el.getBoundingClientRect().top - containerTop;
      if (offsetFromTop <= activeThreshold) {
        activeIdx = i;
      }
    }

    // Calculate smooth sub-section progress between current heading and next heading
    let sectionPct = 0;
    const currEl = domNodes[currentHeadings[activeIdx]?.domIndex];
    if (currEl && activeIdx < currentHeadings.length - 1) {
      const nextEl = domNodes[currentHeadings[activeIdx + 1]?.domIndex];
      if (nextEl) {
        const currTop = currEl.getBoundingClientRect().top - containerTop;
        const nextTop = nextEl.getBoundingClientRect().top - containerTop;
        const span = Math.max(1, nextTop - currTop);
        sectionPct = Math.min(1, Math.max(0, (activeThreshold - currTop) / span));
      }
    }

    const currentId = currentHeadings[activeIdx].id;
    setActiveHeadingId((prev) => (prev === currentId ? prev : currentId));
    updateTimelineVisuals(activeIdx, sectionPct);
  };

  const handleScroll = () => {
    syncScrollTracking();
  };

  // Extract topics & sub-topics from rendered rich-text notes for Tablet/Desktop Left Track Timeline
  useEffect(() => {
    if (lessonType === 'video' || lessonType === 'mcq' || lessonType === 'quiz' || !highlightedContent) {
      headingsRef.current = [];
      setHeadings([]);
      setActiveHeadingId(null);
      return;
    }

    const extractHeadings = () => {
      const domNodes = getHeadingDomNodes();
      const extracted: { id: string; text: string; level: number; domIndex: number }[] = [];

      domNodes.forEach((node, idx) => {
        const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text) return;
        const id = `lesson-heading-${lesson?.id || 'doc'}-${idx}`;
        node.id = id;
        node.style.scrollMarginTop = '24px';
        const level = parseInt(node.tagName.replace('H', ''), 10) || 2;
        extracted.push({ id, text, level, domIndex: idx });
      });

      headingsRef.current = extracted;
      setHeadings(extracted);
      if (extracted.length > 0) {
        syncScrollTracking();
      } else {
        setActiveHeadingId(null);
      }
    };

    const frame = requestAnimationFrame(extractHeadings);
    const timer = setTimeout(extractHeadings, 120);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [lesson?.id, lessonType, highlightedContent]);

  // Ensure native scroll listener is attached even across layout changes
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    const onScroll = () => syncScrollTracking();
    container.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      container.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [lesson?.id, headings.length]);

  // Keep active topic/sub-topic visible & aligned inside sticky sidebar scroll area
  useEffect(() => {
    if (!activeHeadingId || !tocScrollRef.current) return;
    requestAnimationFrame(() => syncScrollTracking());
    const container = tocScrollRef.current;
    const activeBtn = container.querySelector(`[data-heading-id="${activeHeadingId}"]`) as HTMLElement | null;
    if (activeBtn) {
      const btnTop = activeBtn.offsetTop;
      const btnBottom = btnTop + activeBtn.offsetHeight;
      const viewTop = container.scrollTop;
      const viewBottom = viewTop + container.clientHeight;
      if (btnTop < viewTop + 12) {
        container.scrollTo({ top: Math.max(0, btnTop - 16), behavior: 'smooth' });
      } else if (btnBottom > viewBottom - 12) {
        container.scrollTo({ top: btnBottom - container.clientHeight + 16, behavior: 'smooth' });
      }
    }
  }, [activeHeadingId, headings.length]);

  const scrollToHeading = (headingId: string, domIndex?: number) => {
    const container = scrollRef.current;
    const domNodes = getHeadingDomNodes();
    const target =
      (typeof domIndex === 'number' ? domNodes[domIndex] : undefined) ||
      document.getElementById(headingId);
    if (!container || !target) return;

    const topOffset =
      target.getBoundingClientRect().top -
      container.getBoundingClientRect().top +
      container.scrollTop -
      18;

    setActiveHeadingId(headingId);
    container.scrollTo({ top: Math.max(0, topOffset), behavior: 'smooth' });
  };

  const isCompleted = userProgress.includes(lesson.id);

  useEffect(() => {
    setSelectedAnswers({});
    setSubUrl("");
    setSubmission(null);
    setCurrentQuestionIndex(0);
  }, [lesson?.id]);

  // Fetch existing submission for the lesson (with offline local fallback for 3G networks)
  useEffect(() => {
    if (!studentId || !lesson?.id) return;
    const fetchSubmission = async () => {
      setLoadingSubmission(true);
      try {
        const res = await fetch(`/api/submissions?lessonId=${encodeURIComponent(lesson.id)}`);
        const payload = res.ok ? await res.json().catch(() => ({})) : {};
        const data = payload?.submission;
        if (data) {
          setSubmission(data);
          setSubUrl(data.content_url || "");
        } else if (typeof window !== 'undefined') {
          // Check local offline cache on slow 3G
          const localCache = window.localStorage.getItem(`vision_quiz_sub_${lesson.id}`);
          if (localCache) {
            try {
              const parsed = JSON.parse(localCache);
              setSubmission(parsed);
              if (parsed.content_url) setSubUrl(parsed.content_url);
            } catch {}
          }
        }
      } catch (err) {
        console.warn("Error fetching submission (using offline cache if present):", err);
        if (typeof window !== 'undefined') {
          const localCache = window.localStorage.getItem(`vision_quiz_sub_${lesson.id}`);
          if (localCache) {
            try {
              const parsed = JSON.parse(localCache);
              setSubmission(parsed);
              if (parsed.content_url) setSubUrl(parsed.content_url);
            } catch {}
          }
        }
      } finally {
        setLoadingSubmission(false);
      }
    };
    fetchSubmission();
  }, [lesson?.id, studentId]);

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subUrl.trim()) return;
    setSubmitting(true);
    const localSub = {
      lesson_id: lesson.id,
      student_id: studentId,
      content_url: subUrl.trim(),
      status: 'submitted',
      submitted_at: new Date().toISOString()
    };
    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "lesson",
          lessonId: lesson.id,
          contentUrl: subUrl.trim(),
          status: "submitted",
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload?.error || "Submission failed");
      const saved = payload?.submission || localSub;
      setSubmission(saved);
      try {
        window.localStorage.setItem(`vision_quiz_sub_${lesson.id}`, JSON.stringify(saved));
      } catch {}
      // Auto complete the lesson
      if (!isCompleted) {
        toggleCompletion(lesson.id, false);
      }
      setFeedback({ message: "Solution submitted successfully!", type: "success" });
    } catch (err) {
      console.warn("Network slow or offline, saving solution locally:", err);
      setSubmission(localSub);
      try {
        window.localStorage.setItem(`vision_quiz_sub_${lesson.id}`, JSON.stringify(localSub));
      } catch {}
      if (!isCompleted) {
        toggleCompletion(lesson.id, false);
      }
      setFeedback({ message: "Saved locally (offline mode). Will sync when connected.", type: "info" });
    } finally {
      setSubmitting(false);
    }
  };

  const submitQuizResult = async () => {
    if (submitting) return;
    setSubmitting(true);
    const correctCount = questions.filter(q => selectedAnswers[q.id] === q.correctIndex).length;
    const scoreStr = `${correctCount}/${questions.length}`;
    const localFallback = {
      lesson_id: lesson.id,
      student_id: studentId,
      content_url: `Completed Quiz: Score ${scoreStr}`,
      score: scoreStr,
      status: 'submitted',
      submitted_at: new Date().toISOString()
    };

    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "lesson_quiz",
          lessonId: lesson.id,
          selectedAnswers,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload?.error || "Quiz submission failed");
      const saved = payload?.submission || localFallback;
      setSubmission(saved);
      try {
        window.localStorage.setItem(`vision_quiz_sub_${lesson.id}`, JSON.stringify(saved));
      } catch {}
      // Auto complete the lesson
      if (!isCompleted) {
        toggleCompletion(lesson.id, false);
      }
      setFeedback({ message: "Quiz score submitted successfully!", type: "success" });
    } catch (err) {
      console.warn("Network slow or offline, saving quiz score locally:", err);
      setSubmission(localFallback);
      try {
        window.localStorage.setItem(`vision_quiz_sub_${lesson.id}`, JSON.stringify(localFallback));
      } catch {}
      if (!isCompleted) {
        toggleCompletion(lesson.id, false);
      }
      setFeedback({ message: "Quiz score saved locally (offline mode).", type: "info" });
    } finally {
      setSubmitting(false);
    }
  };

  // Extract MCQ questions
  const getQuestions = (): MCQQuestion[] => {
    const content = lesson.notes_content || "";
    const match = content.match(/<!-- MCQ_QUESTIONS_JSON:(.*?) -->/);
    if (match && match[1]) {
      try {
        return JSON.parse(match[1]);
      } catch (e) {
        console.error("Error parsing MCQ questions in viewer:", e);
      }
    }
    return [];
  };

  const questions = getQuestions();

  // Syntax highlighting, macOS header, Copy buttons to code blocks, and responsive wrappers to tables
  useEffect(() => {
    const enhanceDom = () => {
      enhanceCodeBlocks();
      const root = articleRef.current || document;
      const tables = root.querySelectorAll('.rich-content table, table');
      tables.forEach((tbl) => {
        if (tbl.parentElement?.classList.contains('table-responsive-wrapper')) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'table-responsive-wrapper';
        tbl.parentNode?.insertBefore(wrapper, tbl);
        wrapper.appendChild(tbl);
      });
    };

    const raf = requestAnimationFrame(enhanceDom);
    const t1 = setTimeout(enhanceDom, 50);
    const t2 = setTimeout(enhanceDom, 250);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [lesson?.id, highlightedContent]);

  return (
    <div className={`fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[100] flex items-center justify-center animate-in fade-in duration-300 ${isFullScreen ? 'p-0' : 'p-0 sm:p-4'}`} role="dialog" aria-modal="true">
      {/* Unsubmitted Quiz Exit Warning Modal */}
      {showExitWarning && (
        <div className="fixed inset-0 z-[150] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl border border-slate-100 text-center animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 bg-amber-50 text-amber-500 rounded-3xl flex items-center justify-center mx-auto mb-4 border border-amber-100">
              <HelpCircle size={32} />
            </div>
            <h3 className="text-xl font-black text-slate-900 tracking-tight mb-2">
              Leave Quiz Without Submitting?
            </h3>
            <p className="text-xs font-semibold text-slate-500 leading-relaxed mb-6">
              You have answered <span className="font-extrabold text-slate-800">{Object.keys(selectedAnswers).length}</span> question(s). Your score will not be saved if you exit now.
            </p>
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <button
                onClick={() => setShowExitWarning(false)}
                className="w-full py-3 px-5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs transition-all shadow-md shadow-indigo-100 cursor-pointer active:scale-95"
              >
                Continue Quiz
              </button>
              <button
                onClick={onClose}
                className="w-full py-3 px-5 rounded-2xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 font-extrabold text-xs transition-all cursor-pointer border border-slate-200"
              >
                Exit Without Saving
              </button>
            </div>
          </div>
        </div>
      )}
      <div className={`bg-white shadow-2xl animate-in zoom-in-95 duration-300 flex flex-col relative transition-all duration-500 ease-in-out overflow-hidden ${
        isFullScreen 
          ? 'w-full h-full rounded-none' 
          : lessonType === 'mcq'
          ? 'w-full max-w-2xl rounded-none sm:rounded-3xl h-full sm:h-auto max-h-full sm:max-h-[92vh]'
          : 'w-full max-w-5xl rounded-none sm:rounded-[3rem] h-full sm:h-auto max-h-full sm:max-h-[95vh]'
      }`}>
        
        {/* Sticky Top Scroll Progress Indicator */}
        <div 
          className="h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-600 transition-all duration-150 absolute top-0 left-0 z-50"
          style={{ width: `${scrollProgress}%` }}
        />

        <div className={`safe-top-bar px-4 py-3 sm:px-6 sm:py-3.5 flex items-center justify-between bg-white border-b border-slate-100 shrink-0 ${isFullScreen ? 'rounded-none' : 'rounded-none sm:rounded-t-2xl sm:rounded-t-[2.5rem]'}`}>
          <div className="flex flex-col min-w-0 pr-2">
            <h3 className="text-sm sm:text-lg font-bold text-slate-900 tracking-tight line-clamp-2 leading-snug">{lesson.title}</h3>
            {(() => {
              const displayDuration = (() => {
                if (lesson.duration && lesson.duration !== '0') return `${lesson.duration} min`;
                if (lesson.duration_mins && lesson.duration_mins > 0) return `${lesson.duration_mins} min`;
                if (lesson.notes_content) {
                  const stats = calculateReadingStats(lesson.notes_content, {
                    lessonType,
                    questionCount: questions?.length || 0
                  });
                  return `${stats.readingTime} min`;
                }
                return lessonType === 'mcq' ? `${Math.max(5, questions?.length || 5)} min` : '5 min';
              })();

              return (
                <p className="text-xs font-semibold text-slate-600 mt-0.5 flex items-center gap-1.5">
                  <span className="capitalize">{lessonType === 'mcq' ? 'Interactive Quiz' : (lesson.lesson_type || lesson.type)}</span>
                  <span>•</span>
                  <span className="flex items-center gap-1 text-slate-600 font-semibold">
                    <Clock size={12} className="text-blue-600 stroke-[2.2]" /> {displayDuration}
                  </span>
                </p>
              );
            })()}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button 
              type="button"
              onClick={handleAttemptClose} 
              aria-label="Close lesson viewer"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-slate-100 active:bg-slate-200 rounded-full transition-all duration-150 text-slate-600 hover:text-slate-900 cursor-pointer touch-manipulation"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {feedback && (
          <div className="px-4 pt-2 bg-white shrink-0">
            <InlineFeedback message={feedback.message} type={feedback.type} onDismiss={() => setFeedback(null)} />
          </div>
        )}

        <div 
          ref={scrollRef}
          onScroll={handleScroll}
          className={`flex-1 overflow-y-auto overflow-x-clip overscroll-x-contain w-full max-w-full min-w-0 bg-white scrollbar-hide relative min-h-0 ${isFullScreen ? 'p-3 sm:p-5' : 'p-3 sm:p-5'}`}
        >
          <div className={`${headings.length > 0 && lessonType !== 'video' && lessonType !== 'mcq' && lessonType !== 'quiz' ? 'max-w-6xl' : 'max-w-4xl'} mx-auto w-full min-w-0`}>
             {isLoadingContent && !lesson?.notes_content && !lesson?.content_url ? (
               <LessonDataLoadingCard />
             ) : contentError && !lesson?.notes_content && !lesson?.content_url ? (
               <div className="my-8 p-6 sm:p-8 rounded-2xl border border-amber-200/80 bg-amber-50/70 text-center space-y-3 max-w-md mx-auto">
                 <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                   <WifiOff size={20} />
                 </div>
                 <div className="space-y-1">
                   <h4 className="text-sm font-bold text-slate-900">Topic unavailable offline</h4>
                   <p className="text-xs text-slate-600 leading-relaxed">{contentError}</p>
                 </div>
                 {onRetryLoad && (
                   <button
                     type="button"
                     onClick={onRetryLoad}
                     className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
                   >
                     <RotateCcw size={13} /> Retry
                   </button>
                 )}
               </div>
             ) : lessonType === 'video' ? (
               <div className="space-y-4 mb-10">
                 <div className="hidden md:flex justify-end">
                   <button 
                     onClick={() => setTheaterMode(!theaterMode)}
                     className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                       theaterMode 
                         ? 'bg-indigo-600 text-white shadow-md' 
                         : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                     }`}
                   >
                     <Tv size={14} /> {theaterMode ? 'Default View' : 'Theater Mode'}
                   </button>
                 </div>
                 
                 <div className={`w-full bg-black rounded-2xl overflow-hidden shadow-xl transition-all duration-500 ${
                   theaterMode 
                     ? 'aspect-video md:max-w-none max-w-full ring-4 ring-indigo-950/20' 
                     : 'aspect-video max-w-3xl mx-auto'
                 }`}>
                    {lesson.content_url ? (
                      <iframe 
                        src={
                          lesson.content_url?.includes('youtu.be') 
                            ? `https://www.youtube.com/embed/${lesson.content_url.split('/').pop()}` 
                            : lesson.content_url?.includes('vimeo.com')
                              ? `https://player.vimeo.com/video/${lesson.content_url.split('/').pop()}`
                              : lesson.content_url?.replace('watch?v=', 'embed/')
                        } 
                        className="w-full h-full border-0" 
                        allowFullScreen 
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 bg-slate-900 gap-4">
                        <Video size={48} className="opacity-20" />
                        <p className="text-sm font-medium">Video content not available</p>
                      </div>
                    )}
                 </div>
               </div>
             ) : lessonType === 'mcq' ? (
                <div 
                  className={`space-y-4 mb-6 animate-in fade-in duration-300 select-none relative min-h-[350px] ${isScreenShielded ? 'filter blur-2xl opacity-10 pointer-events-none' : ''}`}
                  onContextMenu={(e) => e.preventDefault()}
                  onCopy={(e) => e.preventDefault()}
                  onCut={(e) => e.preventDefault()}
                >
                  {isScreenShielded && (
                    <div 
                      onClick={() => setIsScreenShielded(false)}
                      className="absolute inset-0 z-50 bg-slate-950/95 backdrop-blur-3xl flex flex-col items-center justify-center p-8 text-center rounded-3xl animate-in fade-in duration-100 cursor-pointer pointer-events-auto"
                    >
                      <div className="w-16 h-16 bg-rose-500/20 text-rose-500 rounded-3xl flex items-center justify-center mb-4 border border-rose-500/30">
                        <ShieldAlert size={32} />
                      </div>
                      <h3 className="text-xl font-black text-white mb-2">🔒 Quiz Screen Protected</h3>
                      <p className="text-xs font-semibold text-slate-400 max-w-sm mb-5 leading-relaxed">
                        Screen capture, Snipping Tool, and window switching are prohibited during quizzes. Click anywhere on this box to resume.
                      </p>
                      <span className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-widest rounded-xl transition-all shadow-md shadow-rose-900/50">
                        Click to Resume Quiz
                      </span>
                    </div>
                  )}

                  {submission && (
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-3.5 animate-in fade-in zoom-in-95 duration-300">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center shrink-0">
                            <Award size={22} className="animate-in zoom-in-50 duration-300" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">Quiz Completed & Submitted!</h4>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                                Verified ✓
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5 font-medium">
                              Your submitted score is <span className="font-extrabold text-slate-900">{(() => {
                                const parsed = parseScore(submission.score, questions.length);
                                return parsed ? parsed.display : String(submission.score || 'Recorded');
                              })()}</span>.
                            </p>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              {submission.submitted_at 
                                ? `Submitted on ${new Date(submission.submitted_at).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric', year: 'numeric' })}, ${new Date(submission.submitted_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })}`
                                : 'Recorded'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 self-stretch sm:self-auto justify-between sm:justify-end bg-slate-50/60 sm:bg-transparent p-2 sm:p-0 rounded-xl border border-slate-100 sm:border-0">
                          {(() => {
                            const parsed = parseScore(submission.score, questions.length);
                            if (!parsed || parsed.total <= 0) return null;
                            return (
                              <div className="text-left sm:text-right">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Accuracy</span>
                                <p className="text-2xl font-black text-slate-900 leading-none">
                                  {parsed.percentage}%
                                </p>
                              </div>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Smooth Animated Accuracy Bar */}
                      {(() => {
                        const parsed = parseScore(submission.score, questions.length);
                        if (!parsed || parsed.total <= 0) return null;
                        return (
                          <div className="space-y-1">
                            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-indigo-600 rounded-full transition-all duration-700 ease-out"
                                style={{ width: `${parsed.percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })()}

                      {/* Clean Action Row */}
                      <div className="flex items-center justify-between pt-1">
                        <button
                          onClick={() => setShowReviewQuestions(!showReviewQuestions)}
                          className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1.5 transition-colors cursor-pointer py-1"
                        >
                          <HelpCircle size={14} />
                          {showReviewQuestions ? 'Hide Questions' : 'Review Questions & Answers'}
                        </button>
                        <button
                          onClick={onClose}
                          className="px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all cursor-pointer active:scale-95"
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  )}

                  {(!submission || showReviewQuestions) && (
                    <>
                      {/* Compact Progress Header */}
                      {!submission && (
                        <div className="bg-slate-50/80 rounded-2xl p-3 sm:p-3.5 border border-slate-200/70 space-y-2">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                                <HelpCircle size={13} />
                              </div>
                              <span className="text-xs font-bold text-slate-800">
                                Question <span className="text-indigo-600 font-extrabold">{Math.min(currentQuestionIndex + 1, questions.length)}</span> of {questions.length}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-500 tabular-nums">
                                {Object.keys(selectedAnswers).length}/{questions.length} answered
                              </span>
                              {Object.keys(selectedAnswers).length > 0 && (
                                <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">
                                  {Math.round((Object.keys(selectedAnswers).length / Math.max(questions.length, 1)) * 100)}%
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Animated Progress Bar */}
                          <div className="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden">
                            <div 
                              className="h-full bg-indigo-600 rounded-full transition-all duration-300 ease-out"
                              style={{ width: `${(Object.keys(selectedAnswers).length / Math.max(questions.length, 1)) * 100}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {/* Questions Container (One question at a time) */}
                      <div className="space-y-3.5">
                        {questions.length === 0 ? (
                          <div className="py-12 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                            <HelpCircle size={24} className="mx-auto text-slate-350 mb-2" />
                            <p className="text-xs font-semibold text-slate-500">No questions found for this quiz.</p>
                          </div>
                        ) : (
                          <>
                            {/* Question Selector Pills */}
                            <div className="flex items-center gap-1.5 overflow-x-auto py-1 px-0.5 scrollbar-none">
                              {questions.map((item, idx) => {
                                const isAns = selectedAnswers[item.id] !== undefined || Boolean(submission);
                                const userAns = selectedAnswers[item.id] !== undefined ? selectedAnswers[item.id] : item.correctIndex;
                                const isCorrect = userAns === item.correctIndex;
                                const isCurrent = idx === currentQuestionIndex;

                                return (
                                  <button
                                    key={item.id}
                                    onClick={() => setCurrentQuestionIndex(idx)}
                                    className={`w-8 h-8 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer flex items-center justify-center border active:scale-90 ${
                                      isCurrent
                                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs ring-2 ring-indigo-200 scale-105'
                                        : isAns
                                        ? isCorrect
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300 font-black'
                                          : 'bg-rose-50 text-rose-700 border-rose-300 font-black'
                                        : 'bg-white text-slate-600 border-slate-200/80 hover:bg-slate-100'
                                    }`}
                                    title={`Go to Question ${idx + 1}`}
                                  >
                                    {idx + 1}
                                  </button>
                                );
                              })}
                            </div>

                            {/* Single Current Question Card */}
                            {(() => {
                              const safeIndex = Math.min(currentQuestionIndex, questions.length - 1);
                              const q = questions[safeIndex];
                              if (!q) return null;

                              const answerSelected = selectedAnswers[q.id] !== undefined || Boolean(submission);
                              const userAns = selectedAnswers[q.id] !== undefined ? selectedAnswers[q.id] : q.correctIndex;

                              return (
                                <div 
                                  key={q.id}
                                  className="p-4 sm:p-5 bg-white border border-slate-200/80 rounded-2xl flex flex-col gap-3.5 shadow-2xs transition-all duration-200 animate-in fade-in slide-in-from-right-2"
                                >
                                  <div className="flex justify-between items-start gap-3">
                                    <p className="text-xs sm:text-sm font-black text-slate-900 leading-snug">
                                      <span className="text-indigo-600 font-extrabold mr-1.5">Q{safeIndex + 1}.</span> 
                                      {q.question}
                                    </p>
                                    {answerSelected && (
                                      <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border shrink-0 animate-in zoom-in-95 ${
                                        userAns === q.correctIndex 
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                                          : 'bg-rose-50 text-rose-700 border-rose-200'
                                      }`}>
                                        {userAns === q.correctIndex ? '✓ Correct' : '✗ Incorrect'}
                                      </span>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {q.options.map((opt, optIdx) => {
                                      const letter = ['A', 'B', 'C', 'D'][optIdx];
                                      const isCorrect = optIdx === q.correctIndex;
                                      const isSelected = userAns === optIdx;

                                      let optStyle = "bg-slate-50/70 hover:bg-slate-100/80 border-slate-200/80 text-slate-800 hover:border-slate-300";
                                      let Icon = null;

                                      if (answerSelected) {
                                        if (isCorrect) {
                                          optStyle = "bg-emerald-50 text-emerald-900 border-emerald-400 font-bold shadow-2xs";
                                          Icon = <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />;
                                        } else if (isSelected) {
                                          optStyle = "bg-rose-50 text-rose-900 border-rose-400 font-bold shadow-2xs";
                                          Icon = <XCircle size={15} className="text-rose-600 shrink-0" />;
                                        } else {
                                          optStyle = "bg-slate-50/40 border-slate-100 text-slate-400 opacity-50";
                                        }
                                      }

                                      return (
                                        <button
                                          key={optIdx}
                                          disabled={answerSelected}
                                          onClick={() => setSelectedAnswers(prev => ({ ...prev, [q.id]: optIdx }))}
                                          className={`p-3 rounded-xl border text-xs flex items-center justify-between transition-all gap-2.5 text-left ${optStyle} ${
                                            !answerSelected ? 'cursor-pointer active:scale-[0.98]' : ''
                                          }`}
                                        >
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            <span className={`w-5 h-5 shrink-0 rounded-md flex items-center justify-center text-[10px] font-black transition-all ${
                                              answerSelected && isCorrect
                                                ? 'bg-emerald-600 text-white'
                                                : answerSelected && isSelected
                                                ? 'bg-rose-600 text-white'
                                                : 'bg-white text-slate-700 border border-slate-200 shadow-2xs'
                                            }`}>
                                              {letter}
                                            </span>
                                            <span className="leading-snug text-xs font-semibold">{opt}</span>
                                          </div>
                                          {Icon}
                                        </button>
                                      );
                                    })}
                                  </div>

                                  {answerSelected && (
                                    <div className={`p-3 rounded-xl border text-xs leading-relaxed animate-in fade-in zoom-in-95 duration-200 ${
                                      userAns === q.correctIndex 
                                        ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900' 
                                        : 'bg-rose-50/50 border-rose-200 text-rose-900'
                                    }`}>
                                      <p className="font-extrabold text-xs flex items-center gap-1.5">
                                        {userAns === q.correctIndex 
                                          ? "🎉 Correct Answer!" 
                                          : `❌ Incorrect. The correct option is ${['A', 'B', 'C', 'D'][q.correctIndex]}.`
                                        }
                                      </p>
                                      {q.explanation && (
                                        <p className="mt-1 font-medium text-slate-600 text-[11px] leading-relaxed">
                                          <span className="font-bold text-slate-700">Explanation:</span> {q.explanation}
                                        </p>
                                      )}
                                    </div>
                                  )}

                                  {/* Navigation Footer */}
                                  <div className="flex items-center justify-between gap-2 sm:gap-3 pt-3 border-t border-slate-100 mt-1">
                                    <button
                                      disabled={safeIndex === 0}
                                      onClick={() => setCurrentQuestionIndex(prev => Math.max(0, prev - 1))}
                                      className="px-3 py-2 sm:py-1.5 min-h-[38px] rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-30 disabled:cursor-not-allowed text-slate-700 font-bold text-xs flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                                    >
                                      <ChevronLeft size={14} /> Previous
                                    </button>

                                    <span className="text-[11px] font-bold text-slate-400">
                                      {safeIndex + 1} / {questions.length}
                                    </span>

                                    {safeIndex < questions.length - 1 ? (
                                      <button
                                        onClick={() => setCurrentQuestionIndex(prev => Math.min(questions.length - 1, prev + 1))}
                                        className="px-4 py-2 sm:py-1.5 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1 transition-all shadow-xs cursor-pointer active:scale-95"
                                      >
                                        Next <ChevronRight size={14} />
                                      </button>
                                    ) : !submission ? (
                                      <button
                                        onClick={submitQuizResult}
                                        disabled={submitting}
                                        className="px-4 py-2 sm:py-1.5 min-h-[38px] bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs disabled:opacity-50 active:scale-95"
                                      >
                                        {submitting ? <Loader2 className="animate-spin" size={13} /> : <Upload size={13} />}
                                        Submit Quiz
                                      </button>
                                    ) : (
                                      <button
                                        onClick={onClose}
                                        className="px-4 py-2 sm:py-1.5 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1 transition-all shadow-xs cursor-pointer active:scale-95"
                                      >
                                        Done <CheckCircle2 size={13} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })()}

                            {/* Score Summary Block */}
                            {!submission && Object.keys(selectedAnswers).length === questions.length && (
                              <div className="p-4 sm:p-5 bg-white border border-slate-200/80 rounded-2xl shadow-xs flex flex-col sm:flex-row justify-between items-center gap-4 animate-in zoom-in-95 duration-300">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center shrink-0">
                                    <Award size={22} />
                                  </div>
                                  <div>
                                    <h4 className="text-sm font-bold text-slate-900 tracking-tight">All Questions Answered!</h4>
                                    <p className="text-xs text-slate-500 font-medium">
                                      You scored {questions.filter(q => selectedAnswers[q.id] === q.correctIndex).length} of {questions.length} questions.
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-4 self-stretch sm:self-auto justify-between sm:justify-end">
                                  <div className="text-right">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Score</span>
                                    <p className="text-2xl font-black text-slate-900 leading-none">
                                      {Math.round((questions.filter(q => selectedAnswers[q.id] === q.correctIndex).length / Math.max(questions.length, 1)) * 100)}%
                                    </p>
                                  </div>
                                  <button
                                    onClick={submitQuizResult}
                                    disabled={submitting}
                                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95 disabled:opacity-50"
                                  >
                                    {submitting ? <Loader2 className="animate-spin" size={13} /> : <Upload size={13} />}
                                    Submit Score
                                  </button>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </>
                  )}
                </div>
             ) : (
               <div className={`mb-10 ${headings.length > 0 ? 'md:grid md:grid-cols-[225px_minmax(0,1fr)] lg:grid-cols-[260px_minmax(0,1fr)] md:gap-6 lg:gap-8 items-start' : ''}`}>
                  {/* Left Sticky Heading Track Timeline (Tablet & Desktop only) */}
                  {headings.length > 0 && (() => {
                    const activeIdx = Math.max(0, headings.findIndex((h) => h.id === activeHeadingId));
                    const trackFillPct = headings.length > 1 ? Math.round((activeIdx / (headings.length - 1)) * 100) : 100;
                    const activeItem = headings[activeIdx] || headings[0];
                    const baseLevel = Math.min(...headings.map((h) => h.level));

                    return (
                      <aside className="hidden md:block md:sticky md:top-4 self-start">
                        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs space-y-2.5">
                          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                            <ListOrdered size={14} className="text-blue-600 shrink-0" />
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Topics Track
                            </span>
                          </div>

                          <div
                            ref={tocScrollRef}
                            className="max-h-[72vh] overflow-y-auto scrollbar-hide"
                          >
                            <div ref={railContainerRef} className="relative pl-5 space-y-1">
                              {/* Vertical Base Track (GPU smooth scaleY fill from emerald to blue) */}
                              <div className="absolute left-[7px] top-3.5 bottom-3.5 w-[2px] bg-slate-200 rounded-full overflow-hidden">
                                <div
                                  ref={trackFillRef}
                                  className="w-full h-full bg-gradient-to-b from-emerald-500 via-blue-500 to-blue-600 rounded-full origin-top transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                />
                              </div>

                              {/* Smooth Sliding Active Highlight Pill */}
                              <div
                                ref={activePillRef}
                                aria-hidden="true"
                                className="absolute left-5 right-0 top-0 rounded-lg bg-blue-50 pointer-events-none opacity-0 transition-[transform,height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                              />

                              {headings.map((item, idx) => {
                                const isActive = item.id === activeItem?.id;
                                const isPassed = idx < activeIdx;
                                const isSub = item.level > baseLevel;

                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    data-heading-id={item.id}
                                    onClick={() => scrollToHeading(item.id, item.domIndex)}
                                    className={`relative z-10 w-full text-left py-1.5 px-2.5 rounded-lg transition-colors duration-200 cursor-pointer flex items-start gap-2 group ${
                                      isActive
                                        ? 'text-blue-600 font-semibold'
                                        : isPassed
                                        ? 'text-slate-700 hover:bg-slate-50/70 hover:text-slate-900'
                                        : 'text-slate-500 hover:bg-slate-50/70 hover:text-slate-900'
                                    } ${isSub ? 'text-[11px] pl-4 font-normal' : 'text-xs font-medium'}`}
                                  >
                                    {/* Timeline Node Dot */}
                                    <span
                                      data-dot="true"
                                      className={`absolute rounded-full transition-[transform,background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 ${
                                        isSub
                                          ? 'w-2 h-2 -left-[15px] top-[11px]'
                                          : 'w-2.5 h-2.5 -left-[16px] top-[10px]'
                                      } ${
                                        isActive
                                          ? 'bg-blue-600 ring-4 ring-blue-500/25 scale-115'
                                          : isPassed
                                          ? 'bg-emerald-500 scale-100'
                                          : 'bg-white border-2 border-slate-300 group-hover:border-blue-400'
                                      }`}
                                    />
                                    <span className="line-clamp-2 leading-snug">{item.text}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </aside>
                    );
                  })()}

                  {/* Right Main Notes Content */}
                  <div className="w-full max-w-full min-w-0">
                    {lesson.content_url?.startsWith('http') && (
                      <div className="flex flex-col sm:flex-row justify-between items-start gap-4 mb-6">
                        <a 
                          href={lesson.content_url} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="px-6 py-2.5 bg-blue-600 text-white rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:bg-blue-700 transition-all shadow-md shrink-0 cursor-pointer"
                        >
                           Start Material <ExternalLink size={14} />
                        </a>
                      </div>
                    )}
                    <article 
                      ref={articleRef}
                      className="prose prose-slate max-w-none w-full min-w-0 overflow-x-clip text-slate-600 leading-relaxed text-base"
                      style={{ '--notes-font-size': `${zoomLevel}px` } as React.CSSProperties}
                    >
                       {highlightedContent ? (
                         <MemoizedRichContent html={highlightedContent} />
                       ) : (lesson.lesson_type || lesson.type)?.toLowerCase().includes('offline') ? (
                         <div>
                            <p className="text-indigo-600 font-bold mb-4">Offline Class Details:</p>
                            <p className="font-semibold text-slate-700">{lesson.content_url}</p>
                         </div>
                       ) : (
                         <>
                            {lesson.content_url?.startsWith('http') ? (
                              <div className="space-y-4">
                                <p className="font-semibold">Use the button above to view the associated material.</p>
                                <p className="text-slate-400 italic text-xs break-all">Source: {lesson.content_url}</p>
                              </div>
                            ) : (
                              <p className="whitespace-pre-wrap font-medium">{lesson.content_url}</p>
                            )}
                         </>
                       )}
                    </article>
                  </div>
               </div>
             )}

              {lessonType !== 'mcq' && lessonType !== 'quiz' && (
                <div className="mt-10 pt-6 border-t border-slate-100 space-y-6">
                {initialTests.filter(t => {
                   const lessonTitle = (lesson?.title || "").toLowerCase();
                   const tTitle = (t?.title || "").toLowerCase();
                   const hasTitle = lessonTitle && tTitle ? tTitle.includes(lessonTitle) : false;
                   if (!hasTitle) return false;
                   const sched = currentSchedules.find(s => s.type === 'test' && (s?.title || "").toLowerCase().includes(tTitle));
                   if (!sched) return false;
                   const sDate = new Date(sched.date);
                   const [h, mins] = (sched.start_time || "00:00").split(':');
                   sDate.setHours(parseInt(h), parseInt(mins), 0);
                   return now >= sDate;
                 }).length > 0 && (
                  <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="space-y-1">
                      <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">Homework Assignments</h3>
                      <p className="hidden sm:block text-xs text-slate-500 font-medium">Complete these tests to validate and master your knowledge:</p>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:gap-4">
                      {initialTests
                        .filter(t => {
                          const lessonTitle = (lesson?.title || "").toLowerCase();
                          const tTitle = (t?.title || "").toLowerCase();
                          return lessonTitle && tTitle ? tTitle.includes(lessonTitle) : false;
                        })
                        .map(test => (
                          <Link 
                            key={test.id}
                            href={`/tests?testId=${test.id}`}
                            className="group flex items-center justify-between p-3.5 sm:p-5 bg-gradient-to-br from-slate-50 to-white hover:from-rose-50/40 hover:to-rose-50/10 rounded-2xl transition-all border border-slate-100 hover:border-rose-100/50 hover:shadow-lg hover:shadow-rose-500/5 hover:-translate-y-0.5"
                          >
                            <div className="flex items-center gap-3 sm:gap-4 min-w-0 pr-2">
                              <div className="w-10 h-10 sm:w-12 sm:h-12 bg-white rounded-xl flex items-center justify-center text-rose-500 shadow-xs group-hover:scale-110 transition-transform shrink-0">
                                <FileText size={20} className="sm:w-6 sm:h-6" />
                              </div>
                              <div className="min-w-0">
                                <h4 className="font-bold text-slate-900 group-hover:text-rose-600 transition-colors text-xs sm:text-sm truncate">{test.title}</h4>
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-0.5">{test.duration_minutes} Mins • {test.type || 'Daily Test'}</p>
                              </div>
                            </div>
                            <div className="px-3 py-1.5 sm:px-4 sm:py-2 bg-white text-slate-900 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-xs group-hover:bg-rose-500 group-hover:text-white transition-all cursor-pointer border border-slate-100 shrink-0">
                              Start
                            </div>
                          </Link>
                        ))}
                    </div>
                  </div>
                )}

                {initialMaterials.filter(m => {
                   const lessonTitle = (lesson?.title || "").toLowerCase();
                   const mTitle = (m?.title || "").toLowerCase();
                   const hasTitle = lessonTitle && mTitle ? mTitle.includes(lessonTitle) : false;
                   if (!hasTitle) return false;
                   const sched = currentSchedules.find(s => s.type === 'assignment' && (s?.title || "").toLowerCase().includes(mTitle));
                   if (!sched) return false;
                   const sDate = new Date(sched.date);
                   const [h, mins] = (sched.start_time || "00:00").split(':');
                   sDate.setHours(parseInt(h), parseInt(mins), 0);
                   return now >= sDate;
                 }).length > 0 && (
                  <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
                    <div className="space-y-1">
                      <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">Study Materials</h3>
                      <p className="hidden sm:block text-xs text-slate-500 font-medium">Handy references, notes, and study guides for this class:</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
                      {initialMaterials
                        .filter(m => {
                          const lessonTitle = (lesson?.title || "").toLowerCase();
                          const mTitle = (m?.title || "").toLowerCase();
                          return lessonTitle && mTitle ? mTitle.includes(lessonTitle) : false;
                        })
                        .map(material => (
                          <a 
                            key={material.id}
                            href={material.content_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex flex-col p-3.5 sm:p-5 bg-gradient-to-br from-slate-50 to-white hover:from-blue-50/40 hover:to-blue-50/10 rounded-2xl border border-slate-100 hover:border-blue-100/50 hover:shadow-lg hover:shadow-blue-500/5 hover:-translate-y-0.5 transition-all"
                          >
                            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-blue-50 rounded-lg flex items-center justify-center text-blue-600 mb-3 sm:mb-4 group-hover:scale-110 transition-transform">
                              <BookOpen size={18} className="sm:w-5 sm:h-5" />
                            </div>
                            <h4 className="font-bold text-slate-900 mb-1.5 sm:mb-2 leading-tight group-hover:text-blue-600 transition-colors text-xs sm:text-sm">{material.title}</h4>
                            <div className="mt-auto flex items-center justify-between">
                              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{material.type} • {material.file_size || material.duration || 'Article'}</span>
                              <ExternalLink size={14} className="text-slate-300 group-hover:text-blue-500" />
                            </div>
                          </a>
                        ))}
                    </div>
                  </div>
                )}

                {/* Submission Form Card for Assignment & Project */}
                {(lessonType === 'assignment' || lessonType === 'project') && (
                  <div className="bg-slate-50 border border-slate-100 rounded-3xl p-6 space-y-4 my-8">
                    <h4 className="text-sm font-black text-slate-900 flex items-center gap-2 uppercase tracking-wider">
                      <FileUp size={16} className="text-indigo-600" />
                      Submission Panel
                    </h4>
                    
                    {loadingSubmission ? (
                      <div className="flex items-center gap-2 text-xs text-slate-400 font-bold">
                        <Loader2 className="animate-spin" size={14} /> Loading submission status...
                      </div>
                    ) : submission ? (
                      <div className="space-y-3 bg-white p-5 rounded-2xl border border-slate-100/80 shadow-sm">
                        <div className="flex items-center gap-2 text-xs font-black text-emerald-600 uppercase tracking-widest bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-100/50 w-fit">
                          <CheckCircle2 size={14} /> Submitted Successfully!
                        </div>
                        <div className="text-xs font-bold text-slate-600 space-y-2 pt-2">
                          <p>
                            <span className="font-black uppercase tracking-wider text-[10px] text-slate-400 mr-2">Link:</span>
                            <a href={submission.content_url} target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline break-all">
                              {submission.content_url}
                            </a>
                          </p>
                          <p>
                            <span className="font-black uppercase tracking-wider text-[10px] text-slate-400 mr-2">Date:</span>
                            {new Date(submission.submitted_at).toLocaleString()}
                          </p>
                          {submission.score && (
                            <p>
                              <span className="font-black uppercase tracking-wider text-[10px] text-slate-400 mr-2">Grade:</span>
                              <span className="px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded font-black">{submission.score}</span>
                            </p>
                          )}
                          {submission.feedback && (
                            <div className="p-3 bg-amber-50 border border-amber-100 rounded-xl text-[11px] text-slate-700 italic mt-2">
                              <span className="font-black uppercase tracking-wider text-[9px] text-amber-800 block not-italic mb-1">Feedback:</span>
                              "{submission.feedback}"
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleUrlSubmit} className="space-y-3 bg-white p-5 rounded-2xl border border-slate-100/80 shadow-sm">
                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">
                            Solution URL / Link (Google Drive, GitHub, Loom, etc.)
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              required
                              type="url"
                              value={subUrl}
                              onChange={(e) => setSubUrl(e.target.value)}
                              placeholder="https://github.com/... or Google Drive URL"
                              className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-600 focus:bg-white text-sm font-semibold text-slate-800"
                            />
                            <button
                              type="submit"
                              disabled={submitting}
                              className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[10px] uppercase tracking-widest rounded-xl transition-all active:scale-95 disabled:opacity-50 shrink-0 flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                            >
                              {submitting ? (
                                <Loader2 className="animate-spin" size={12} />
                              ) : (
                                <Upload size={12} />
                              )}
                              Submit Solution
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {!isCompleted && lessonType !== 'mcq' && lessonType !== 'quiz' && (
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button 
                      type="button"
                      onClick={() => {
                        toggleCompletion(lesson.id, isCompleted);
                        onClose();
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl font-bold text-xs tracking-wide transition-all active:scale-95 cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm inline-flex items-center gap-2"
                    >
                      <CheckCircle2 size={15} />
                      <span>Mark as Complete</span>
                    </button>
                    
                    <button 
                      type="button"
                      onClick={onClose}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl font-semibold text-xs border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-all cursor-pointer"
                    >
                      Skip for now
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Mobile-only floating Zoom Controls for theory/notes */}
        {lessonType !== 'video' && lessonType !== 'mcq' && lessonType !== 'quiz' && (
          <div className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-50 flex items-center gap-1 bg-slate-950/85 backdrop-blur-md p-1 rounded-2xl border border-white/10 shadow-2xl sm:hidden">
            <button 
              type="button"
              onClick={handleZoomOut}
              disabled={zoomLevel <= 12}
              aria-label="Zoom out text"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-white/10 active:bg-white/5 disabled:opacity-40 rounded-xl text-white transition-all cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut size={16} />
            </button>
            <span className="text-xs font-bold text-slate-200 px-1 select-none min-w-[36px] text-center">
              {Math.round((zoomLevel / 16) * 100)}%
            </span>
            <button 
              type="button"
              onClick={handleZoomIn}
              disabled={zoomLevel >= 28}
              aria-label="Zoom in text"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-white/10 active:bg-white/5 disabled:opacity-40 rounded-xl text-white transition-all cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
