"use client";

import { useEffect, useMemo } from "react";
import { ArrowLeft, X } from "lucide-react";
import { enhanceCodeBlocks, renderHighlightedHtml } from "@/lib/codeHighlighter";
import { formatTitleCase } from "@/lib/ui-helpers";

interface NoteViewerProps {
  item: any;
  onClose: () => void;
}

export default function NoteViewer({ item, onClose }: NoteViewerProps) {
  const highlightedContent = useMemo(() => {
    if (!item?.code_content) return '';
    return renderHighlightedHtml(item.code_content);
  }, [item?.code_content]);

  useEffect(() => {
    if (item?.code_content) {
      const t1 = setTimeout(() => enhanceCodeBlocks(), 50);
      const t2 = setTimeout(() => enhanceCodeBlocks(), 300);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [item?.code_content]);

  if (!item) return null;

  return (
    <div className="fixed inset-0 bg-white z-[100] flex flex-col animate-in fade-in duration-150" role="dialog" aria-modal="true">
      {/* Sticky Header with safe area */}
      <div className="safe-top-bar px-4 sm:px-6 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 sticky top-0 bg-white/95 backdrop-blur-md z-10">
        <div className="flex items-center gap-2 min-w-0">
          <button 
            type="button"
            onClick={onClose}
            aria-label="Back to materials list"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-slate-100 rounded-xl transition-colors text-slate-600 hover:text-slate-900 shrink-0 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug line-clamp-2">{formatTitleCase(item.title)}</h3>
            <p className="text-xs font-medium text-slate-600 truncate mt-0.5">
              {formatTitleCase(item.courses?.title)} • {item.duration || "Reading Material"}
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-2 shrink-0">
          <button 
            type="button"
            onClick={onClose}
            aria-label="Close note viewer"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-slate-900 text-white rounded-xl hover:bg-slate-800 transition-colors shadow-sm cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Reading Area */}
      <div className="flex-1 overflow-y-auto bg-white scrollbar-hide py-6 sm:py-10 px-4 sm:px-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <article className="max-w-3xl mx-auto">
          <div 
            className="rich-content prose prose-slate prose-sm sm:prose-base max-w-none 
              prose-headings:font-bold prose-headings:text-slate-900 prose-headings:tracking-tight
              prose-p:text-slate-700 prose-p:leading-relaxed
              prose-strong:text-slate-900 prose-strong:font-bold
              prose-img:rounded-2xl prose-img:shadow-lg
              prose-li:text-slate-700"
            dangerouslySetInnerHTML={{ __html: highlightedContent }}
          />
        </article>
      </div>
    </div>
  );
}
