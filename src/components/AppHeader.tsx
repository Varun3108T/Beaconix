"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ThemeToggle from "@/components/ThemeToggle";

type AppHeaderProps = {
  userName?: string | null;
};

export default function AppHeader({ userName: propUserName }: AppHeaderProps) {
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
    {
      href: "/reports",
      label: "Reports",
      active: pathname === "/reports" || pathname.startsWith("/reports/"),
    },
    {
      href: "/settings/business",
      label: "Settings",
      active: pathname === "/settings" || pathname.startsWith("/settings/"),
    },
  ];

  return (
    <header className="border-b border-slate-200 bg-white px-4 py-3.5 sm:px-8 sm:py-4 dark:border-[#303036] dark:bg-[#111113]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <Link
          href="/"
          className="order-1 text-2xl font-bold tracking-tight text-blue-700 dark:text-blue-500"
        >
          Beaconix
        </Link>

        <div className="order-2 flex shrink-0 items-center gap-2 sm:gap-3 md:order-3">
          {displayName && (
            <span className="hidden text-sm font-medium text-slate-700 lg:inline dark:text-slate-300">
              Hi, {displayName}
            </span>
          )}

          <ThemeToggle />

          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:hover:bg-[#3f3f46]"
          >
            {isLoggingOut ? "Logging out..." : "Log Out"}
          </button>
        </div>

        <nav
          aria-label="Primary navigation"
          className="order-3 flex w-full items-center gap-1 overflow-x-auto pb-0.5 md:order-2 md:mr-auto md:ml-4 md:w-auto md:pb-0"
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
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
    </header>
  );
}
