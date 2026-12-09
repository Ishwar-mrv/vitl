"use client";

import React, { useState } from "react";
import {
  Code2,
  Cpu,
  FileSpreadsheet,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";

export function getCourseVisuals(title: string) {
  const titleLower = (title || "").toLowerCase();
  if (titleLower.includes("web") || titleLower.includes("html") || titleLower.includes("css")) {
    return {
      icon: <Code2 size={22} />,
      iconBg: "bg-orange-500/15 text-orange-500 border-orange-500/25",
      accentGradient: "from-orange-500/20 via-amber-500/10 to-slate-900/5",
    };
  }
  if (
    titleLower.includes("python") ||
    titleLower.includes("programming") ||
    titleLower.includes("code") ||
    titleLower.includes("dsa") ||
    titleLower.includes("algorithm")
  ) {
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
  if (
    titleLower.includes("excel") ||
    titleLower.includes("office") ||
    titleLower.includes("tally") ||
    titleLower.includes("workspace")
  ) {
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

export function resolveCourseImageUrl(course: {
  image_url?: string | null;
  thumbnail_url?: string | null;
  banner_url?: string | null;
  cover_image?: string | null;
} | null | undefined): string | null {
  const raw = course?.image_url || course?.thumbnail_url || course?.banner_url || course?.cover_image;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

interface CourseCoverBannerProps {
  imageUrl?: string | null;
  title: string;
  accentGradient: string;
  icon: React.ReactNode;
  badges?: React.ReactNode;
  heightClass?: string;
}

/**
 * Displays a course cover image with a themed icon fallback when unavailable.
 */
export function CourseCoverBanner({
  imageUrl,
  title,
  accentGradient,
  icon,
  badges,
  heightClass = "aspect-video",
}: CourseCoverBannerProps) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  const showImage = Boolean(imageUrl && failedImageUrl !== imageUrl);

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
            onError={() => setFailedImageUrl(imageUrl || null)}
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
