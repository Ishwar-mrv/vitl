"use client";

import { useEffect, useState } from "react";
import { Sun, Moon, Monitor } from "lucide-react";

export type ThemePreference = "Light" | "Dark" | "System";

const THEME_STORAGE_KEY = "vision_pref_theme";

export function applyThemePreference(pref: ThemePreference) {
  if (typeof window === "undefined") return;
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved =
    pref === "Dark" || (pref === "System" && prefersDark) ? "dark" : "light";

  const root = document.documentElement;
  root.setAttribute("data-theme", resolved);
  root.style.colorScheme = resolved;
  if (resolved === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemePreference>("System");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemePreference | null;
      const initial: ThemePreference =
        saved === "Light" || saved === "Dark" || saved === "System" ? saved : "System";
      setTheme(initial);
      applyThemePreference(initial);
    } catch {
      applyThemePreference("System");
    }

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMediaChange = () => {
      try {
        const current = (localStorage.getItem(THEME_STORAGE_KEY) as ThemePreference | null) || "System";
        if (current === "System") {
          applyThemePreference("System");
        }
      } catch {
        // ignore storage errors
      }
    };

    const handleSync = () => {
      try {
        const current = (localStorage.getItem(THEME_STORAGE_KEY) as ThemePreference | null) || "System";
        setTheme(current);
        applyThemePreference(current);
      } catch {
        // ignore storage errors
      }
    };

    mediaQuery.addEventListener("change", handleMediaChange);
    window.addEventListener("vision_theme_change", handleSync);
    window.addEventListener("storage", handleSync);

    return () => {
      mediaQuery.removeEventListener("change", handleMediaChange);
      window.removeEventListener("vision_theme_change", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, []);

  const handleSelect = (next: ThemePreference) => {
    setTheme(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    applyThemePreference(next);
    window.dispatchEvent(new Event("vision_theme_change"));
  };

  const options: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
    { value: "Light", label: "Light", icon: Sun },
    { value: "Dark", label: "Dark", icon: Moon },
    { value: "System", label: "System", icon: Monitor },
  ];

  // Compact cycle button on <sm viewports, 3-option segmented control on sm+
  const activeOption = options.find((o) => o.value === theme) || options[2];
  const nextOption = options[(options.findIndex((o) => o.value === theme) + 1) % options.length];
  const ActiveIcon = activeOption.icon;

  return (
    <>
      <button
        type="button"
        onClick={() => handleSelect(nextOption.value)}
        aria-label={`Theme: ${theme}. Switch to ${nextOption.label}`}
        title={`Theme: ${theme} (tap for ${nextOption.label})`}
        className="sm:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border transition-colors duration-150 cursor-pointer"
        style={{
          backgroundColor: "var(--surface-2)",
          borderColor: "var(--border)",
          color: "var(--text)",
        }}
      >
        {mounted ? <ActiveIcon size={18} /> : <Monitor size={18} />}
      </button>

      <div
        role="group"
        aria-label="Theme preference"
        className="hidden sm:inline-flex items-center p-1 rounded-xl border"
        style={{
          backgroundColor: "var(--surface-2)",
          borderColor: "var(--border)",
        }}
      >
        {options.map(({ value, label, icon: Icon }) => {
          const isSelected = mounted && theme === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => handleSelect(value)}
              aria-pressed={isSelected}
              aria-label={`Use ${label} theme`}
              className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
              style={
                isSelected
                  ? {
                      backgroundColor: "var(--primary)",
                      color: "#FFFFFF",
                    }
                  : {
                      color: "var(--text-muted)",
                    }
              }
            >
              <Icon size={13} />
              <span className="hidden xl:inline">{label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
