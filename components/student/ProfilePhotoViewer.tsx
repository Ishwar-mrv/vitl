"use client";

import { useState } from "react";

interface ProfilePhotoViewerProps {
  photoUrl: string;
  name: string;
}

export function ProfilePhotoViewer({ photoUrl, name }: ProfilePhotoViewerProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <button
      type="button"
      onClick={() => setExpanded(!expanded)}
      title={expanded ? "Tap to shrink photo" : "Tap to expand photo"}
      aria-label={expanded ? `Shrink photo of ${name}` : `Expand photo of ${name}`}
      className={`
        relative z-10 shrink-0 cursor-pointer overflow-hidden p-0
        border-2 border-white shadow-sm ring-1 ring-slate-200/80
        transition-all duration-200 ease-in-out
        ${expanded
          ? "w-56 h-56 sm:w-64 sm:h-64 rounded-2xl shadow-xl"
          : "w-16 h-16 sm:w-20 sm:h-20 rounded-2xl"
        }
      `}
    >
      <img
        src={photoUrl}
        alt={name}
        width={80}
        height={80}
        loading="lazy"
        decoding="async"
        className="w-full h-full object-cover"
        draggable={false}
      />
    </button>
  );
}
