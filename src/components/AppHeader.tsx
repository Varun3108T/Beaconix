"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type AppHeaderProps = {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  userName?: string | null;
};

const themeListeners = new Set<() => void>();

function subscribeTheme(callback: () => void) {
  themeListeners.add(callback);
  return () => {
    themeListeners.delete(callback);
  };
}

function getThemeSnapshot(): boolean {
  try {
    return window.localStorage.getItem("beaconix-theme") === "dark";
  } catch {
    return false;
  }
}

function getServerThemeSnapshot(): boolean {
  return false;
}

export function useBeaconixTheme() {
  const isDarkMode = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );

  const toggleDarkMode = () => {
    const next = !getThemeSnapshot();
    try {
      window.localStorage.setItem("beaconix-theme", next ? "dark" : "light");
    } catch {
      // Ignore storage access errors
    }
    themeListeners.forEach((cb) => cb());
  };

  return { isDarkMode, toggleDarkMode };
}

export default function AppHeader({
  isDarkMode,
  onToggleDarkMode,
  userName: propUserName,
}: AppHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [fetchedUserName, setFetchedUserName] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const displayName = propUserName ?? fetchedUserName;

  useEffect(() => {
    if (propUserName !== undefined) return;
    const loadUser = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        setFetchedUserName(user.user_metadata?.full_name || user.email || null);
      }
    };
    loadUser();
  }, [propUserName]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } catch (error) {
      console.error("Error signing out:", error);
      setIsLoggingOut(false);
    }
  };

  const navItems = [
    { href: "/", label: "Dashboard", active: pathname === "/" },
    {
      href: "/quotations",
      label: "Quotations",
      active: pathname === "/quotations" || pathname.startsWith("/quotations/"),
    },
    {
      href: "/invoices",
      label: "Invoices",
      active: pathname === "/invoices" || pathname.startsWith("/invoices/"),
    },
    {
      href: "/payments",
      label: "Payments",
      active: pathname === "/payments" || pathname.startsWith("/payments/"),
    },
  ];

  return (
    <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-8 dark:border-[#303036] dark:bg-[#111113]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6">
          <Link
            href="/"
            className="text-2xl font-bold tracking-tight text-blue-700 dark:text-blue-500"
          >
            Beaconix
          </Link>

          <nav aria-label="Primary navigation" className="flex items-center gap-1">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  item.active
                    ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#27272a] dark:hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {displayName && (
            <span className="hidden text-sm font-medium text-slate-700 sm:inline dark:text-slate-300">
              Hi, {displayName}
            </span>
          )}

          <button
            type="button"
            onClick={onToggleDarkMode}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${
              isDarkMode
                ? "bg-slate-800 text-yellow-300 hover:bg-slate-700"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            {isDarkMode ? "☀️ Light Mode" : "🌙 Dark Mode"}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:hover:bg-[#3f3f46]"
          >
            {isLoggingOut ? "Logging out..." : "Log Out"}
          </button>
        </div>
      </div>
    </header>
  );
}
