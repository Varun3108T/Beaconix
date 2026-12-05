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
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/85 px-4 py-3 backdrop-blur-md sm:px-8 sm:py-3.5 dark:border-neutral-800 dark:bg-black/85">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <Link
          href="/"
          className="order-1 inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-black transition-opacity hover:opacity-80 dark:text-white"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-black text-xs font-bold tracking-tighter text-white dark:bg-white dark:text-black"
          >
            B
          </span>
          <span>Beaconix</span>
        </Link>

        <div className="order-2 flex shrink-0 items-center gap-2 sm:gap-2.5 md:order-3">
          {displayName && (
            <span className="hidden text-xs font-medium text-zinc-500 lg:inline dark:text-zinc-400">
              {displayName}
            </span>
          )}

          <ThemeToggle />

          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 transition-colors hover:border-zinc-400 hover:bg-zinc-50 disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-100 dark:hover:border-neutral-600 dark:hover:bg-neutral-900"
          >
            {isLoggingOut ? "Logging out..." : "Log Out"}
          </button>
        </div>

        <nav
          aria-label="Primary navigation"
          className="order-3 flex w-full items-center gap-1 overflow-x-auto pb-0.5 md:order-2 md:mr-auto md:ml-6 md:w-auto md:pb-0"
        >
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium tracking-wide transition-colors ${
                item.active
                  ? "bg-black text-white dark:bg-white dark:text-black"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-black dark:text-zinc-400 dark:hover:bg-neutral-900 dark:hover:text-white"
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
