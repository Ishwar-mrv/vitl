import { 
  Calendar, 
  CheckCircle2, 
  BookOpen, 
  TrendingUp, 
  Flame, 
  Users,
  PlayCircle
} from "lucide-react";

export function HeaderSkeleton() {
  return (
    <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 animate-pulse">
      <div>
        <div className="h-8 w-48 bg-slate-200 rounded-lg mb-2" />
        <div className="h-4 w-64 bg-slate-100 rounded-md" />
      </div>
      <div className="h-10 w-32 bg-slate-100 rounded-xl" />
    </section>
  );
}

export function StatsSkeleton() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 animate-pulse">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="bg-slate-50/50 p-4 rounded-xl border border-slate-100 flex items-center gap-3">
          <div className="w-9 h-9 bg-slate-200 rounded-lg shrink-0" />
          <div className="space-y-2 flex-1">
            <div className="h-5 w-16 bg-slate-200 rounded" />
            <div className="h-3 w-12 bg-slate-100 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CourseCardSkeleton() {
  return (
    <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm animate-pulse">
      <div className="flex flex-col md:flex-row gap-6 items-center">
        <div className="w-36 h-36 rounded-full bg-slate-100 border-4 border-slate-50 shrink-0" />
        <div className="flex-1 space-y-4 w-full">
          <div className="space-y-2">
            <div className="h-3 w-20 bg-slate-100 rounded" />
            <div className="h-7 w-3/4 bg-slate-200 rounded" />
          </div>
          <div className="h-3 w-full bg-slate-50 rounded-full border border-slate-100" />
          <div className="flex gap-3">
            <div className="h-6 w-24 bg-slate-50 rounded-lg border border-slate-100" />
            <div className="h-6 w-24 bg-slate-50 rounded-lg border border-slate-100" />
          </div>
          <div className="h-11 w-44 bg-slate-900/10 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm space-y-4 animate-pulse">
      <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
        <div className="w-11 h-11 bg-slate-200 rounded-xl" />
        <div className="space-y-1">
          <div className="h-4 w-24 bg-slate-200 rounded" />
          <div className="h-3 w-16 bg-slate-100 rounded" />
        </div>
      </div>
      <div className="space-y-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-12 bg-slate-50/50 rounded-xl border border-slate-100/50" />
        ))}
      </div>
    </div>
  );
}

export function NextLessonSkeleton() {
  return (
    <div className="bg-slate-100 rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-6 animate-pulse">
      <div className="flex items-center gap-4 w-full">
        <div className="w-12 h-12 bg-slate-200 rounded-xl shrink-0" />
        <div className="space-y-2 flex-1">
          <div className="h-4 w-20 bg-slate-200 rounded" />
          <div className="h-6 w-1/2 bg-slate-200 rounded" />
        </div>
      </div>
      <div className="h-12 w-36 bg-slate-200 rounded-xl" />
    </div>
  );
}

export function QuickLinksSkeleton() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 animate-pulse">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="h-16 bg-white rounded-xl border border-slate-100" />
      ))}
    </div>
  );
}

export function CurriculumSkeleton() {
  return (
    <div className="max-w-4xl mx-auto space-y-3 pb-20 animate-pulse">
      {/* Course Header Skeleton */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="space-y-1.5 flex-1">
            <div className="h-5 w-32 bg-slate-200 rounded-md" />
            <div className="h-3 w-44 bg-slate-100 rounded" />
          </div>
          <div className="h-6 w-24 bg-slate-100 rounded-full" />
        </div>
        <div className="h-1.5 w-full bg-slate-100 rounded-full" />
        <div className="grid grid-cols-4 divide-x divide-slate-100 bg-slate-50/70 rounded-xl border border-slate-200/60 py-2 px-1 text-center">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="px-1 flex flex-col items-center gap-1">
              <div className="h-2.5 w-10 bg-slate-200 rounded" />
              <div className="h-4 w-6 bg-slate-200 rounded" />
            </div>
          ))}
        </div>
      </div>

      {/* Tabs Skeleton */}
      <div className="h-9 bg-slate-100 rounded-xl" />

      {/* Timeline/List Skeleton */}
      <div className="space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="bg-white rounded-xl border border-slate-200/70 p-2.5 flex items-center justify-between">
            <div className="flex items-center gap-3 flex-1">
              <div className="w-7 h-7 bg-slate-100 rounded-lg shrink-0" />
              <div className="space-y-1.5 flex-1">
                <div className="h-3.5 w-1/2 bg-slate-200 rounded" />
                <div className="h-2.5 w-1/4 bg-slate-100 rounded" />
              </div>
            </div>
            <div className="w-14 h-6 bg-slate-100 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AttendanceSkeleton() {
  return (
    <div className="space-y-3.5 animate-pulse">
      {/* Compact Overview Card Skeleton */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="space-y-1.5">
            <div className="h-3 w-28 bg-slate-200 rounded" />
            <div className="h-8 w-20 bg-slate-200 rounded-md" />
          </div>
          <div className="w-12 h-12 rounded-full bg-slate-100" />
        </div>
        <div className="h-2 w-full bg-slate-100 rounded-full" />
        <div className="grid grid-cols-4 divide-x divide-slate-100 bg-slate-50/70 rounded-xl border border-slate-200/60 py-2.5 px-1">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <div className="h-2.5 w-10 bg-slate-200 rounded" />
              <div className="h-4 w-6 bg-slate-200 rounded" />
            </div>
          ))}
        </div>
      </div>

      {/* History List Skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-3 sm:px-4 border-b border-slate-100 flex items-center justify-between">
          <div className="h-4 w-28 bg-slate-200 rounded" />
          <div className="flex gap-1">
            <div className="h-6 w-12 bg-slate-100 rounded-lg" />
            <div className="h-6 w-14 bg-slate-100 rounded-lg" />
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-slate-100 rounded-xl" />
                <div className="space-y-1">
                  <div className="h-3.5 w-24 bg-slate-200 rounded" />
                  <div className="h-2.5 w-40 bg-slate-100 rounded" />
                </div>
              </div>
              <div className="h-6 w-16 bg-slate-100 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ProfilePageSkeleton() {
  return (
    <div className="max-w-4xl space-y-4 pb-10 animate-pulse">
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-200" />
        <div className="space-y-2 flex-1 w-full text-center sm:text-left">
          <div className="h-2.5 w-24 bg-slate-200 rounded mx-auto sm:mx-0" />
          <div className="h-6 w-44 bg-slate-200 rounded mx-auto sm:mx-0" />
          <div className="flex gap-2 justify-center sm:justify-start">
            <div className="h-5 w-20 bg-slate-100 rounded-md" />
            <div className="h-5 w-24 bg-slate-100 rounded-md" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[1, 2].map((i) => (
          <div key={i} className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3.5">
            <div className="h-4 w-36 bg-slate-200 rounded pb-2.5 border-b border-slate-100" />
            <div className="space-y-3">
              {[1, 2, 3].map((j) => (
                <div key={j} className="flex items-start gap-2.5">
                  <div className="w-7 h-7 bg-slate-100 rounded-lg shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-2.5 w-16 bg-slate-100 rounded" />
                    <div className="h-3.5 w-36 bg-slate-200 rounded" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs md:col-span-2 space-y-3.5">
          <div className="h-4 w-36 bg-slate-200 rounded pb-2.5 border-b border-slate-100" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-1.5">
                <div className="h-2.5 w-16 bg-slate-100 rounded" />
                <div className="h-3.5 w-28 bg-slate-200 rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CalendarSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Calendar Grid Skeleton */}
        <div className="lg:col-span-2 bg-white rounded-[2.5rem] border border-slate-100 p-8 shadow-sm space-y-6">
          <div className="flex items-center justify-between">
            <div className="h-7 w-40 bg-slate-200 rounded" />
            <div className="flex gap-2">
              <div className="w-10 h-10 bg-slate-100 rounded-full" />
              <div className="w-10 h-10 bg-slate-100 rounded-full" />
            </div>
          </div>
          <div className="grid grid-cols-7 gap-4">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
              <div key={`${d}-${i}`} className="h-4 text-center text-[10px] font-black text-slate-300">{d}</div>
            ))}
            {Array.from({ length: 35 }).map((_, i) => (
              <div key={i} className="aspect-square bg-slate-50 rounded-2xl border border-slate-100/50" />
            ))}
          </div>
        </div>

        {/* Sidebar Events Skeleton */}
        <div className="space-y-6">
          <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm space-y-4">
            <div className="h-6 w-32 bg-slate-200 rounded" />
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex gap-4">
                  <div className="w-12 h-12 bg-slate-100 rounded-2xl" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-3/4 bg-slate-200 rounded" />
                    <div className="h-3 w-1/2 bg-slate-100 rounded" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardLoadingSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading dashboard">
      {/* Welcome Banner Skeleton */}
      <div
        className="rounded-[14px] border p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div className="space-y-2.5 flex-1 w-full max-w-md">
          <div className="h-7 w-56 rounded-lg" style={{ backgroundColor: "var(--surface-2)" }} />
          <div className="h-4 w-72 rounded-md" style={{ backgroundColor: "var(--surface-2)" }} />
        </div>
        <div
          className="hidden md:block h-24 w-[270px] rounded-[14px] border shrink-0"
          style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--border)" }}
        />
      </div>

      {/* 6 Stat Cards Skeleton (2 cols mobile, 2x3 tablet, 3x2 desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="rounded-[14px] border p-4 sm:p-6 min-w-[140px] flex items-center gap-3.5"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          >
            <div className="w-11 h-11 rounded-xl shrink-0" style={{ backgroundColor: "var(--surface-2)" }} />
            <div className="space-y-2 flex-1 min-w-0">
              <div className="h-6 w-16 rounded" style={{ backgroundColor: "var(--surface-2)" }} />
              <div className="h-3.5 w-28 rounded" style={{ backgroundColor: "var(--surface-2)" }} />
              <div className="h-3 w-20 rounded" style={{ backgroundColor: "var(--surface-2)" }} />
            </div>
          </div>
        ))}
      </div>

      {/* 3-Column Content List Skeletons */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {[0, 1, 2].map((col) => (
          <div key={col} className="lg:col-span-4 space-y-6">
            {[0, 1].map((card) => (
              <div
                key={card}
                className="rounded-[14px] border p-6 space-y-4"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <div className="flex items-center justify-between">
                  <div className="h-4 w-32 rounded" style={{ backgroundColor: "var(--surface-2)" }} />
                  <div className="h-4 w-12 rounded" style={{ backgroundColor: "var(--surface-2)" }} />
                </div>
                <div className="space-y-3">
                  {[0, 1].map((row) => (
                    <div key={row} className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl shrink-0" style={{ backgroundColor: "var(--surface-2)" }} />
                      <div className="space-y-2 flex-1">
                        <div className="h-4 w-3/4 rounded" style={{ backgroundColor: "var(--surface-2)" }} />
                        <div className="h-3 w-1/2 rounded" style={{ backgroundColor: "var(--surface-2)" }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
