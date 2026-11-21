"use client";

import { useTheme } from "@/components/ThemeProvider";

export default function ThemeToggle() {
  const { isDarkMode, isHydrated, toggleTheme } = useTheme();

  const label = isHydrated
    ? isDarkMode
      ? "Switch to light theme"
      : "Switch to dark theme"
    : "Toggle theme";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      aria-pressed={isHydrated ? isDarkMode : undefined}
      className="group inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-amber-600 shadow-xs transition-all duration-200 hover:scale-105 hover:border-slate-300 hover:bg-slate-200/80 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-[#3f3f46] dark:bg-[#27272a] dark:text-yellow-300 dark:hover:border-[#52525b] dark:hover:bg-[#3f3f46]"
    >
      {!isHydrated ? (
        <span className="h-4 w-4" aria-hidden="true" />
      ) : isDarkMode ? (
        /* Lucide Moon icon */
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-[18px] w-[18px] transition-transform duration-300 group-hover:-rotate-12"
          aria-hidden="true"
        >
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        </svg>
      ) : (
        /* Lucide Sun icon */
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-[18px] w-[18px] transition-transform duration-300 group-hover:rotate-45"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2" />
          <path d="M12 20v2" />
          <path d="m4.93 4.93 1.41 1.41" />
          <path d="m17.66 17.66 1.41 1.41" />
          <path d="M2 12h2" />
          <path d="M20 12h2" />
          <path d="m6.34 17.66-1.41 1.41" />
          <path d="m19.07 4.93-1.41 1.41" />
        </svg>
      )}
    </button>
  );
}
