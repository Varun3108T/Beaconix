"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ThemeToggle from "@/components/ThemeToggle";
import BeaconixLogo from "@/components/BeaconixLogo";
import { InteractiveHoverButton } from "@/components/ui/interactive-hover-button";
import { SpotlightNavbar } from "@/components/ui/spotlight-navbar";

type AppHeaderProps = {
  userName?: string | null;
};

const APP_NAV_ITEMS = [
  { href: "/", label: "Workspace" },
  { href: "/quotations", label: "Quotations" },
  { href: "/invoices", label: "Invoices" },
  { href: "/payments", label: "Payments" },
  { href: "/reports", label: "Reports & Analytics" },
];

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

  const activeNavIndex = APP_NAV_ITEMS.findIndex((item) =>
    item.href === "/"
      ? pathname === "/"
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  const isSettingsActive =
    pathname === "/settings" || pathname.startsWith("/settings/");

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/85 px-4 py-3 backdrop-blur-md sm:px-8 sm:py-3.5 dark:border-neutral-800 dark:bg-black/85">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <Link
          href="/"
          className="order-1 inline-flex items-center gap-2.5 text-lg font-bold tracking-[-0.03em] text-black transition-opacity hover:opacity-80 dark:text-white"
        >
          <BeaconixLogo />
          <span className="font-brand">Beaconix</span>
        </Link>

        <div className="order-2 flex shrink-0 items-center gap-2 sm:gap-2.5 lg:order-3">
          {displayName && (
            <span className="hidden text-xs font-medium text-zinc-500 xl:inline dark:text-zinc-400">
              {displayName}
            </span>
          )}

          <Link
            href="/settings/business"
            aria-current={isSettingsActive ? "page" : undefined}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              isSettingsActive
                ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
                : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:text-black dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-300 dark:hover:border-neutral-600 dark:hover:text-white"
            }`}
          >
            Settings
          </Link>

          <ThemeToggle />

          <InteractiveHoverButton
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            text={isLoggingOut ? "Logging out..." : "Log Out"}
            className="px-4 py-1.5 text-xs"
          />
        </div>

        <div className="order-3 flex w-full justify-center overflow-x-auto no-scrollbar lg:order-2 lg:w-auto">
          <SpotlightNavbar
            items={APP_NAV_ITEMS}
            activeIndex={activeNavIndex}
            onItemClick={(item) => router.push(item.href)}
          />
        </div>
      </div>
    </header>
  );
}
