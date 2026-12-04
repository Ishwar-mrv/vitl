"use client";

import { useState, useMemo } from "react";
import { 
  FileText, 
  Video, 
  Download, 
  ExternalLink,
  BookOpen,
  Search,
  X,
  FileSpreadsheet,
  Presentation,
  Filter
} from "lucide-react";
import dynamic from "next/dynamic";
import { EmptyState } from "@/components/ui/MobilePrimitives";
import { formatTitleCase, formatRelativeDate } from "@/lib/ui-helpers";

const NoteViewer = dynamic(() => import("./NoteViewer"), {
  loading: () => (
    <div className="fixed inset-0 bg-white/80 backdrop-blur-sm z-[100] flex items-center justify-center animate-pulse">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-[11px] font-bold text-indigo-600 uppercase tracking-widest">Opening Note...</p>
      </div>
    </div>
  )
});

function getTypeConfig(type: string = "") {
  const t = type.toLowerCase().trim();
  switch (t) {
    case "excel":
    case "sheets":
    case "sheet":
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
    case "pptx":
      return {
        label: "PPT",
        Icon: Presentation,
        badgeCls: "bg-orange-50 text-orange-700 border-orange-200/70",
        iconCls: "bg-orange-50 text-orange-600 border-orange-200/70",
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
    case "onenote":
      return {
        label: "ONENOTE",
        Icon: BookOpen,
        badgeCls: "bg-purple-50 text-purple-700 border-purple-200/70",
        iconCls: "bg-purple-50 text-purple-600 border-purple-200/70",
      };
    case "canva":
      return {
        label: "CANVA",
        Icon: FileText,
        badgeCls: "bg-pink-50 text-pink-700 border-pink-200/70",
        iconCls: "bg-pink-50 text-pink-600 border-pink-200/70",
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
        badgeCls: "bg-amber-50 text-amber-800 border-amber-200/70",
        iconCls: "bg-amber-50 text-amber-600 border-amber-200/70",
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

export default function MaterialsClient({ 
  initialMaterials, 
  schedules, 
  activeBatch 
}: { 
  initialMaterials: any[], 
  schedules: any[], 
  activeBatch: string 
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("all");
  const [viewingCode, setViewingCode] = useState<any>(null);

  // Filter available materials
  const currentlyAvailableMaterials = useMemo(() => {
    return initialMaterials.filter((m: any) => {
      if (m.is_published === false) return false;

      // Check batches array
      if (m.batches && m.batches.length > 0) {
        const cleanActive = activeBatch ? activeBatch.toLowerCase().trim() : "";
        return m.batches.some((b: any) => {
          const bLower = b.trim().toLowerCase();
          return bLower === cleanActive || bLower === "all" || bLower === "all batches";
        });
      }

      // Check legacy batch column
      if (m.batch && m.batch !== "All Batches" && m.batch.trim().toLowerCase() !== "all") {
        const mBatch = m.batch.trim().toLowerCase();
        const cleanActive = activeBatch ? activeBatch.toLowerCase().trim() : "";
        return mBatch.includes(cleanActive) || cleanActive.includes(mBatch);
      }

      return true;
    });
  }, [initialMaterials, activeBatch]);

  // Unique types present in materials for quick filter pills
  const availableTypes = useMemo(() => {
    const typesMap = new Map<string, number>();
    currentlyAvailableMaterials.forEach((m: any) => {
      const typeKey = (m.type || "other").toLowerCase().trim();
      const cfg = getTypeConfig(typeKey);
      typesMap.set(cfg.label, (typesMap.get(cfg.label) || 0) + 1);
    });
    return Array.from(typesMap.entries());
  }, [currentlyAvailableMaterials]);

  // Combined search & type filter
  const filteredMaterials = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return currentlyAvailableMaterials.filter((m: any) => {
      const cfg = getTypeConfig(m.type);
      if (selectedType !== "all" && cfg.label !== selectedType) {
        return false;
      }
      if (!q) return true;
      const titleMatch = (m.title || "").toLowerCase().includes(q);
      const courseMatch = (m.courses?.title || "").toLowerCase().includes(q);
      const typeMatch = cfg.label.toLowerCase().includes(q);
      return titleMatch || courseMatch || typeMatch;
    });
  }, [currentlyAvailableMaterials, selectedType, searchQuery]);

  const handleCardClick = (item: any) => {
    const isCodeNote = (item.type === 'note' || item.type === 'notes' || item.type === 'code') && item.code_content;
    if (isCodeNote) {
      setViewingCode(item);
    } else if (item.content_url) {
      window.open(item.content_url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Filter Bar */}
      <div className="space-y-2">
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notes, study materials..."
            className="w-full pl-10 pr-11 py-2.5 min-h-[44px] text-sm bg-white rounded-xl border border-slate-200/80 focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 text-slate-800 placeholder-slate-500 transition-colors shadow-2xs"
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

        {/* Filter Pills */}
        {availableTypes.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
            <button
              type="button"
              onClick={() => setSelectedType("all")}
              className={`shrink-0 px-3.5 min-h-[44px] rounded-xl text-xs font-bold transition-colors flex items-center cursor-pointer ${
                selectedType === "all"
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/80"
              }`}
            >
              All ({currentlyAvailableMaterials.length})
            </button>
            {availableTypes.map(([label, count]) => (
              <button
                type="button"
                key={label}
                onClick={() => setSelectedType(label)}
                className={`shrink-0 px-3.5 min-h-[44px] rounded-xl text-xs font-bold transition-colors flex items-center cursor-pointer ${
                  selectedType === label
                    ? "bg-indigo-600 text-white shadow-2xs"
                    : "bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/80"
                }`}
              >
                {label} ({count})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Materials List */}
      {filteredMaterials.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={24} className="text-indigo-600" />}
          title="No materials found"
          description={searchQuery || selectedType !== "all"
            ? "Try searching with different keywords or clearing your filter."
            : "No study materials have been uploaded for your current modules yet."}
          actionLabel={searchQuery || selectedType !== "all" ? "Clear filters" : "Open curriculum"}
          actionHref={searchQuery || selectedType !== "all" ? undefined : "/curriculum"}
          onAction={searchQuery || selectedType !== "all"
            ? () => { setSearchQuery(""); setSelectedType("all"); }
            : undefined}
        />
      ) : (
        <div className="space-y-2.5">
          {filteredMaterials.map((item: any) => {
            const config = getTypeConfig(item.type);
            const { Icon } = config;
            const isCodeNote = (item.type === 'note' || item.type === 'notes' || item.type === 'code') && item.code_content;
            const dateStr = item.created_at ? formatRelativeDate(item.created_at) : "";

            return (
              <div 
                key={item.id}
                onClick={() => handleCardClick(item)}
                className="w-full min-w-0 bg-white rounded-xl border border-slate-200/80 hover:border-indigo-300 hover:shadow-2xs transition-colors p-3.5 flex items-center justify-between gap-3 cursor-pointer group"
              >
                {/* Left: Icon */}
                <div className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center border ${config.iconCls}`}>
                  <Icon size={18} />
                </div>

                {/* Middle: Title & Metadata */}
                <div className="min-w-0 flex-1 space-y-1">
                  <h4 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-indigo-600 transition-colors">
                    {formatTitleCase(item.title)}
                  </h4>
                  {item.courses?.title && (
                    <p className="text-xs text-slate-600 font-medium truncate">
                      {formatTitleCase(item.courses.title)}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 font-medium">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold border leading-none ${config.badgeCls}`}>
                      {config.label}
                    </span>
                    {dateStr && (
                      <>
                        <span className="text-slate-300">•</span>
                        <span>{dateStr}</span>
                      </>
                    )}
                    {item.file_size && (
                      <>
                        <span className="text-slate-300 hidden sm:inline">•</span>
                        <span className="hidden sm:inline text-slate-600">
                          {item.file_size}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Right: Action Button (>= 44px tap target) */}
                <div 
                  className="shrink-0 flex justify-end items-center" 
                  onClick={(e) => e.stopPropagation()}
                >
                  {isCodeNote ? (
                    <button
                      type="button"
                      onClick={() => setViewingCode(item)}
                      className="min-h-[44px] px-3.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                      aria-label={`Read note: ${item.title}`}
                    >
                      <BookOpen size={14} />
                      <span>Read note</span>
                    </button>
                  ) : (
                    <a
                      href={item.content_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer ${
                        item.type === 'pdf'
                          ? 'bg-slate-800 hover:bg-slate-900 text-white'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                      }`}
                      aria-label={`${item.type === 'pdf' ? 'Download' : 'Open'} ${item.title}`}
                    >
                      {item.type === 'pdf' ? <Download size={14} /> : <ExternalLink size={14} />}
                      <span>{item.type === 'pdf' ? 'Get file' : 'Open link'}</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Screen Note Viewer */}
      {viewingCode && (
        <NoteViewer 
          item={viewingCode} 
          onClose={() => setViewingCode(null)} 
        />
      )}
    </div>
  );
}
