"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, MotionConfig } from "motion/react";
import {
  Users,
  Calendar,
  FileText,
  Receipt,
  CreditCard,
  ShieldCheck,
  Check,
  ArrowLeft,
} from "lucide-react";
import BeaconixLogo from "@/components/BeaconixLogo";
import ThemeToggle from "@/components/ThemeToggle";
import { InteractiveHoverLink } from "@/components/ui/interactive-hover-button";
import { SpotlightNavbar } from "@/components/ui/spotlight-navbar";
import BeamWordmarkFooter from "@/components/ui/beam-wordmark-footer";
import { useTheme } from "@/components/ThemeProvider";
import {
  SpotlightFeatureCard,
  CrmDemo,
  CalendarDemo,
  QuotationDemo,
  SnapshotDemo,
  PaymentsDemo,
  AgingRlsDemo,
} from "@/components/landing/FeatureCardDemos";

type Category = "all" | "operations" | "billing" | "security";

const CATEGORIES: { id: Category; label: string }[] = [
  { id: "all", label: "All Modules" },
  { id: "operations", label: "Operations & CRM" },
  { id: "billing", label: "Billing & GST" },
  { id: "security", label: "Finance & Security" },
];

const FEATURE_MODULES = [
  {
    code: "01",
    category: "operations" as const,
    tag: "CRM & Directory",
    title: "Customer CRM & Pipeline",
    summary:
      "Keep every client profile, primary contact, billing address, and linked job history organized in a fast, searchable workspace.",
    icon: Users,
    highlights: [
      "Instant search & Active / Inactive status filtering",
      "Linked job counts and open receivable visibility per client",
      "Clean ScrollStack cards with quick inline edit & delete actions",
      "Tenant-isolated customer records protected by PostgreSQL RLS",
    ],
  },
  {
    code: "02",
    category: "operations" as const,
    tag: "Scheduling",
    title: "Visual Job Calendar & Dispatch",
    summary:
      "Schedule upcoming fieldwork visually across Month, Week, and Day views with instant slide-over inspection.",
    icon: Calendar,
    highlights: [
      "Interactive Month / Week / Day calendar with live job pills",
      "Slide-over Day Details Drawer for inspecting & updating visits",
      "Overdue detection & status progression (Pending → Completed)",
      "Compact mini-calendar date pickers inside job creation forms",
    ],
  },
  {
    code: "03",
    category: "billing" as const,
    tag: "Pre-Sales",
    title: "Branded Quotations & 1-Click Convert",
    summary:
      "Draft itemized quotes with pre-filled workspace currency, GST rates, and payment terms — then convert accepted quotes into invoices in one click.",
    icon: FileText,
    highlights: [
      "Dynamic line items with automatic subtotal, tax & grand total",
      "Status lifecycle tracking: Draft, Sent, Approved, Converted",
      "Instant print-ready branded PDF preview for client sign-off",
      "Atomic 1-click conversion into a numbered GST invoice",
    ],
  },
  {
    code: "04",
    category: "billing" as const,
    tag: "Invoicing",
    title: "Immutable GST Invoice Snapshots",
    summary:
      "Lock your company logo, GSTIN, address, and bank details onto every issued invoice so historical records never drift when branding changes.",
    icon: Receipt,
    highlights: [
      "Sequential invoice numbering & automatic due-date tracking",
      "Immutable company branding & tax snapshot sealed on issue",
      "Real-time Paid, Partially Paid, Sent, and Overdue states",
      "Clean monochrome PDF download ready for accounting & clients",
    ],
  },
  {
    code: "05",
    category: "security" as const,
    tag: "Receivables",
    title: "Partial Payments & Audit Receipts",
    summary:
      "Record full or partial installments across UPI, Bank Transfer, or Cash with exact decimal math and downloadable receipt PDFs.",
    icon: CreditCard,
    highlights: [
      "Zero decimal-drift ledger math across partial installments",
      "Automatic balance recalculation & invoice status updates",
      "Downloadable historical receipt PDFs for every payment",
      "Safe payment reversals that preserve a complete audit trail",
    ],
  },
  {
    code: "06",
    category: "security" as const,
    tag: "Analytics & Isolation",
    title: "Aging Reports & Multi-Tenant RLS",
    summary:
      "Track receivable aging buckets, export clean CSV/PDF summaries, and rely on database-enforced tenant isolation on every query.",
    icon: ShieldCheck,
    highlights: [
      "Receivable aging buckets: Current, 1–30d, 31–60d, 60+ days",
      "Multi-currency reporting without cross-currency mixing",
      "One-click CSV and PDF exports for weekly financial reviews",
      "Supabase Auth (Email, Google, GitHub) + strict RLS policies",
    ],
  },
] as const;

const GUARANTEES = [
  { metric: "₹0.00", label: "Decimal Drift", detail: "Exact integer-safe billing & receipt totals" },
  { metric: "100%", label: "RLS Isolated", detail: "Strict per-tenant PostgreSQL row security" },
  { metric: "1-Click", label: "Quote → Invoice", detail: "Zero re-typing from estimate to GST PDF" },
  { metric: "M / W / D", label: "Live Calendar", detail: "Visual field scheduling with day drawer" },
] as const;

const E_REVEAL = [0.16, 1, 0.3, 1] as const;
const E_SOFT = [0.25, 0.8, 0.3, 1] as const;

export default function FeaturesPage() {
  const [category, setCategory] = useState<Category>("all");
  const router = useRouter();
  const { isDarkMode, isHydrated } = useTheme();
  const useDarkFooter = isHydrated && isDarkMode;

  const visibleModules =
    category === "all"
      ? FEATURE_MODULES
      : FEATURE_MODULES.filter((m) => m.category === category);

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
                activeIndex={1}
                items={[
                  { label: "Overview", href: "/" },
                  { label: "Features", href: "/features" },
                  { label: "Pricing", href: "/pricing" },
                ]}
                onItemClick={(item) => {
                  if (item.href === "/features") return;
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

        {/* Features Hero */}
        <section className="relative overflow-hidden border-b border-zinc-200/80 py-16 sm:py-24 dark:border-neutral-800/80">
          <div
            aria-hidden="true"
            className="mono-grid-bg pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_70%_70%_at_50%_30%,#000_35%,transparent_100%)]"
          />

          <div className="relative mx-auto max-w-6xl px-4 sm:px-8">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.04, ease: E_SOFT }}
            >
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-500 transition-colors hover:text-black dark:text-zinc-400 dark:hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to overview
              </Link>
            </motion.div>

            <div className="mt-6 max-w-3xl">
              <motion.p
                initial={{ opacity: 0, y: 8, scale: 0.972 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.65, delay: 0.06, ease: E_REVEAL }}
                className="text-xs font-semibold uppercase tracking-[0.22em] text-zinc-500 dark:text-zinc-400"
              >
                Platform Capabilities
              </motion.p>

              {/* Behaviour A: Masked line rise */}
              <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] text-black sm:text-6xl sm:leading-[1.06] dark:text-white">
                <span className="block overflow-hidden pt-[0.12em] -mt-[0.12em] pb-[0.06em]">
                  <motion.span
                    className="block will-change-transform"
                    initial={{ y: "105%" }}
                    animate={{ y: "0%" }}
                    transition={{ duration: 1.05, delay: 0.12, ease: E_REVEAL }}
                  >
                    Every module engineered for
                  </motion.span>
                </span>
                <span className="block overflow-hidden pt-[0.12em] -mt-[0.12em] pb-[0.08em]">
                  <motion.span
                    className="block will-change-transform"
                    initial={{ y: "105%" }}
                    animate={{ y: "0%" }}
                    transition={{ duration: 1.05, delay: 0.22, ease: E_REVEAL }}
                  >
                    calm, exact operations.
                  </motion.span>
                </span>
              </h1>

              {/* Behaviour B: Lift + focus pull */}
              <motion.p
                initial={{ opacity: 0, y: 14, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                transition={{ duration: 0.85, delay: 0.58, ease: E_REVEAL }}
                className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-600 will-change-transform sm:text-lg dark:text-zinc-400"
              >
                Explore how Beaconix unifies customer pipelines, visual job
                scheduling, GST-ready quotations &amp; invoices, partial payment
                receipts, and strict multi-tenant security in one minimal
                workspace.
              </motion.p>
            </div>

            {/* Behaviour C: Settle on category filter pills */}
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.972 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.7, delay: 0.78, ease: E_REVEAL }}
              className="mt-9 flex flex-wrap items-center gap-2"
            >
              {CATEGORIES.map((cat) => {
                const isActive = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`cursor-pointer rounded-full border px-4 py-1.5 text-xs font-medium transition-all ${
                      isActive
                        ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
                        : "border-zinc-200 bg-white/80 text-zinc-600 hover:border-zinc-400 hover:text-black dark:border-neutral-800 dark:bg-neutral-950/80 dark:text-zinc-400 dark:hover:border-neutral-600 dark:hover:text-white"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </motion.div>
          </div>
        </section>

        {/* Feature Modules Grid — All 6 Interactive Spotlight Cards with Live Micro-Demos */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-8">
            <div className="grid gap-6 md:grid-cols-2">
              {visibleModules.map((mod, idx) => {
                const Icon = mod.icon;
                return (
                  <SpotlightFeatureCard key={mod.code} idx={idx}>
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-[#fafafa] text-black dark:border-neutral-800 dark:bg-neutral-900 dark:text-white">
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                            {mod.code} · {mod.tag}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Interactive
                        </span>
                      </div>

                      <h2 className="mt-4 text-xl font-semibold tracking-tight text-black dark:text-white">
                        {mod.title}
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {mod.summary}
                      </p>

                      {/* Live Interactive Micro-Demo per Feature Card */}
                      {mod.code === "01" && <CrmDemo />}
                      {mod.code === "02" && <CalendarDemo />}
                      {mod.code === "03" && <QuotationDemo />}
                      {mod.code === "04" && <SnapshotDemo />}
                      {mod.code === "05" && <PaymentsDemo />}
                      {mod.code === "06" && <AgingRlsDemo />}

                      <ul className="mt-5 space-y-2 border-t border-zinc-100 pt-4 dark:border-neutral-900">
                        {mod.highlights.map((item) => (
                          <li
                            key={item}
                            className="flex items-start gap-2.5 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300"
                          >
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white dark:bg-zinc-100 dark:text-black">
                              <Check className="h-2.5 w-2.5" />
                            </span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </SpotlightFeatureCard>
                );
              })}
            </div>
          </div>
        </section>

        {/* Architecture Guarantees Strip */}
        <section className="border-y border-zinc-200 bg-white py-16 dark:border-neutral-800 dark:bg-[#080808]">
          <div className="mx-auto max-w-6xl px-4 sm:px-8">
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {GUARANTEES.map((g) => (
                <div
                  key={g.label}
                  className="border-l border-zinc-200 pl-5 dark:border-neutral-800"
                >
                  <p className="font-mono text-3xl font-semibold tracking-tight text-black dark:text-white">
                    {g.metric}
                  </p>
                  <p className="mt-1 font-mono text-[11px] font-semibold uppercase tracking-widest text-zinc-600 dark:text-zinc-400">
                    {g.label}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-500">
                    {g.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom CTA Strip */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 text-center sm:px-8 md:flex-row md:text-left">
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                Get Started
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-black sm:text-3xl dark:text-white">
                Ready to run your workspace with zero clutter?
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <InteractiveHoverLink
                href="/login"
                text="Sign in"
                className="px-5 py-2.5 text-xs"
              />
              <InteractiveHoverLink
                href="/signup"
                text="Create free account"
                className="px-5 py-2.5 text-xs"
              />
            </div>
          </div>
        </section>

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
