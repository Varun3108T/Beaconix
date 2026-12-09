"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, MotionConfig } from "motion/react";
import { ArrowLeft } from "lucide-react";
import BeaconixLogo from "@/components/BeaconixLogo";
import ThemeToggle from "@/components/ThemeToggle";
import { InteractiveHoverLink } from "@/components/ui/interactive-hover-button";
import { SpotlightNavbar } from "@/components/ui/spotlight-navbar";
import BeamWordmarkFooter from "@/components/ui/beam-wordmark-footer";
import LiquidGlassPricing from "@/components/landing/LiquidGlassPricing";
import { useTheme } from "@/components/ThemeProvider";

const E_SOFT = [0.25, 0.8, 0.3, 1] as const;

export default function PricingPage() {
  const router = useRouter();
  const { isDarkMode, isHydrated } = useTheme();
  const useDarkFooter = isHydrated && isDarkMode;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#fafafa] text-black dark:bg-black dark:text-white">
        {/* Sticky Minimal Navbar */}
        <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/80 backdrop-blur-md dark:border-neutral-800/80 dark:bg-black/80">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-8">
            <motion.div
              initial={{ opacity: 0, y: 9 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.62, delay: 0.46, ease: E_SOFT }}
            >
              <Link
                href="/"
                className="inline-flex items-center gap-2.5 text-lg font-bold tracking-[-0.03em] text-black dark:text-white"
              >
                <BeaconixLogo />
                <span className="font-brand">Beaconix</span>
              </Link>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 9 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.54, ease: E_SOFT }}
              className="hidden md:flex"
            >
              <SpotlightNavbar
                activeIndex={2}
                items={[
                  { label: "Overview", href: "/" },
                  { label: "Features", href: "/features" },
                  { label: "Pricing", href: "/pricing" },
                ]}
                onItemClick={(item) => {
                  if (item.href === "/pricing") return;
                  router.push(item.href);
                }}
              />
            </motion.div>

            <div className="flex items-center gap-2.5">
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.972 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.55, delay: 0.66, ease: E_SOFT }}
              >
                <ThemeToggle />
              </motion.div>
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.972 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.55, delay: 0.68, ease: E_SOFT }}
              >
                <InteractiveHoverLink
                  href="/login"
                  text="Log in"
                  className="px-4 py-1.5 text-xs"
                />
              </motion.div>
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.972 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.55, delay: 0.73, ease: E_SOFT }}
              >
                <InteractiveHoverLink
                  href="/signup"
                  text="Start for free"
                  className="px-4 py-1.5 text-xs"
                />
              </motion.div>
            </div>
          </div>
        </header>

        {/* Back breadcrumb bar */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.04, ease: E_SOFT }}
          className="mx-auto max-w-6xl px-4 pt-8 sm:px-8"
        >
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-500 transition-colors hover:text-black dark:text-zinc-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to overview
          </Link>
        </motion.div>

        {/* Liquid Glass Pricing Section */}
        <LiquidGlassPricing />

        {/* Beam Wordmark Footer */}
        <BeamWordmarkFooter
          brand="Beaconix"
          wordmark="Beaconix"
          company="Beaconix"
          year={2026}
          fontSans="var(--font-brand), var(--font-inter), sans-serif"
          wordWeight={700}
          background={useDarkFooter ? "#050507" : "#fafafa"}
          ink={useDarkFooter ? "#fafafa" : "#09090b"}
          muted={useDarkFooter ? "#a1a1aa" : "#52525b"}
          accent={useDarkFooter ? "#e4e4e7" : "#18181b"}
          wordTop={useDarkFooter ? "#3f3f46" : "#d4d4d8"}
          wordFoot={useDarkFooter ? "#09090b" : "#f4f4f5"}
          socials={[
            {
              label: "GitHub",
              href: "https://github.com/Varun3108T/Beaconix",
              icon: "github",
            },
            { label: "X", href: "#", icon: "x" },
            { label: "LinkedIn", href: "#", icon: "linkedin" },
          ]}
          credits={[
            {
              lead: "CRM, scheduling & GST-ready billing — ",
              label: "Grow with clarity.",
            },
            {
              lead: "Multi-tenant workspace for ",
              label: "calm business operations",
            },
          ]}
          columns={[
            {
              title: "Product",
              links: [
                { label: "Overview", href: "/" },
                { label: "Features", href: "/features" },
                { label: "Pricing", href: "/pricing" },
                { label: "Start for free", href: "/signup" },
              ],
            },
            {
              title: "Account",
              links: [
                { label: "Log in", href: "/login" },
                { label: "Create account", href: "/signup" },
              ],
            },
          ]}
        />
      </div>
    </MotionConfig>
  );
}
