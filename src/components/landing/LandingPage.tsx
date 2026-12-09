"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, MotionConfig } from "motion/react";
import ThemeToggle from "@/components/ThemeToggle";
import BeaconixLogo from "@/components/BeaconixLogo";
import { useTheme } from "@/components/ThemeProvider";
import { InteractiveHoverLink } from "@/components/ui/interactive-hover-button";
import { CardDeal, type DealCard } from "@/components/ui/card-deal";
import BeamWordmarkFooter from "@/components/ui/beam-wordmark-footer";
import { SpotlightNavbar } from "@/components/ui/spotlight-navbar";
import { TestimonialsSection } from "@/components/ui/testimonials-with-marquee";
import BeaconixCoreCube from "@/components/landing/BeaconixCoreCube";
import DeskWorkerScene from "@/components/landing/DeskWorkerScene";

const MODULAR_FEATURES = [
  {
    tag: "01 · CRM",
    title: "Customers & Job Pipelines",
    desc: "Track active customers, assign jobs with due dates, filter by status, and monitor real-time completion rates.",
  },
  {
    tag: "02 · Scheduling",
    title: "Visual Job Calendar",
    desc: "Plan daily and monthly fieldwork on an interactive calendar with clear overdue alerts and time slots.",
  },
  {
    tag: "03 · Billing",
    title: "Quotations → Invoices",
    desc: "Build itemized quotes with decimal-exact discounts and taxes, then convert accepted quotes into invoices atomically.",
  },
  {
    tag: "04 · Receivables",
    title: "Partial Payments & Receipts",
    desc: "Record partial or full payments, reverse mistakes with audit trails, and generate historical payment receipt PDFs.",
  },
  {
    tag: "05 · Analytics",
    title: "Multi-Currency Reports",
    desc: "Track revenue, receivables aging buckets, and customer performance with strict currency isolation and CSV/PDF exports.",
  },
  {
    tag: "06 · Identity",
    title: "Branded PDFs & Snapshots",
    desc: "Configure your logo, GSTIN, default currency, and payment instructions. Issued documents freeze their snapshot forever.",
  },
] as const;

const MODULAR_DEAL_CARDS: DealCard[] = MODULAR_FEATURES.map((item) => ({
  label: `${item.tag} — ${item.title}: ${item.desc}`,
  content: (
    <div className="h-full w-full rounded-[inherit] border border-zinc-800 bg-[var(--deal-bg,#09090b)] text-[var(--deal-ink,#fafafa)] [container-type:size] dark:border-neutral-800 dark:bg-[var(--deal-bg,#0d0d0d)] dark:text-[var(--deal-ink,#fafafa)]">
      <div className="flex h-full flex-col justify-between p-[7.5cqw]">
        <div>
          <p className="font-mono text-[3.3cqw] font-medium uppercase tracking-[0.18em] text-[var(--deal-mute,#a1a1aa)]">
            {item.tag}
          </p>
          <h3 className="mt-[3.5cqw] text-[5.4cqw] font-semibold leading-[1.2] tracking-[-0.025em]">
            {item.title}
          </h3>
        </div>
        <p className="text-[3.85cqw] leading-[1.5] text-[var(--deal-mute,#d4d4d8)] dark:text-[var(--deal-mute,#a1a1aa)]">
          {item.desc}
        </p>
      </div>
    </div>
  ),
}));

type PreviewTab = "customers" | "jobs" | "invoices";

const PREVIEW_ROWS: Record<
  PreviewTab,
  Array<{
    col1: string;
    col2: string;
    status: string;
    statusTone: "neutral" | "success" | "warn" | "danger";
    col4: string;
  }>
> = {
  customers: [
    {
      col1: "Apex Electrical Works",
      col2: "+91 98111 22440",
      status: "Active",
      statusTone: "success",
      col4: "4 open jobs",
    },
    {
      col1: "Northstar Logistics",
      col2: "+91 98765 11209",
      status: "Active",
      statusTone: "success",
      col4: "2 open jobs",
    },
    {
      col1: "Kora Interior Studio",
      col2: "+91 99104 88321",
      status: "Active",
      statusTone: "success",
      col4: "1 scheduled",
    },
    {
      col1: "Veridian Solar Pvt Ltd",
      col2: "+91 97170 55412",
      status: "Inactive",
      statusTone: "neutral",
      col4: "Settled",
    },
  ],
  jobs: [
    {
      col1: "Switchgear Annual Audit",
      col2: "Apex Electrical Works",
      status: "In Progress",
      statusTone: "neutral",
      col4: "Tomorrow · 10:00 AM",
    },
    {
      col1: "Warehouse Lighting Retrofit",
      col2: "Northstar Logistics",
      status: "Pending",
      statusTone: "warn",
      col4: "Dec 11 · 02:30 PM",
    },
    {
      col1: "Showroom Panel Commissioning",
      col2: "Kora Interior Studio",
      status: "Completed",
      statusTone: "success",
      col4: "Completed",
    },
    {
      col1: "Inverter Thermal Inspection",
      col2: "Veridian Solar Pvt Ltd",
      status: "Overdue",
      statusTone: "danger",
      col4: "2 days overdue",
    },
  ],
  invoices: [
    {
      col1: "INV-2026-0142",
      col2: "Apex Electrical Works",
      status: "Paid",
      statusTone: "success",
      col4: "INR 48,500.00",
    },
    {
      col1: "INV-2026-0143",
      col2: "Northstar Logistics",
      status: "Partially Paid",
      statusTone: "warn",
      col4: "INR 1,12,000.00",
    },
    {
      col1: "INV-2026-0144",
      col2: "Kora Interior Studio",
      status: "Sent",
      statusTone: "neutral",
      col4: "INR 32,400.00",
    },
    {
      col1: "INV-2026-0139",
      col2: "Veridian Solar Pvt Ltd",
      status: "Overdue",
      statusTone: "danger",
      col4: "INR 19,800.00",
    },
  ],
};

function pillToneClass(_tone: "neutral" | "success" | "warn" | "danger") {
  void _tone;
  return "text-zinc-900 dark:text-zinc-100";
}

const E_REVEAL = [0.16, 1, 0.3, 1] as const;
const E_SOFT = [0.25, 0.8, 0.3, 1] as const;

export default function LandingPage() {
  const [activeTab, setActiveTab] = useState<PreviewTab>("customers");
  const { isDarkMode, isHydrated } = useTheme();
  const useDarkFooter = isHydrated && isDarkMode;

  const tableHeaders: Record<PreviewTab, [string, string, string, string]> = {
    customers: ["Customer", "Phone", "Status", "Pipeline"],
    jobs: ["Job Title", "Client", "Stage", "Schedule"],
    invoices: ["Invoice #", "Client", "Status", "Amount"],
  };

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
                items={[
                  { label: "Workspace", href: "#workspace-preview" },
                  { label: "Features", href: "#features" },
                  { label: "Workflow", href: "#workflow" },
                ]}
                onItemClick={(item) => {
                  const targetId = item.href.replace(/^#/, "");
                  document
                    .getElementById(targetId)
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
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

        {/* Hero Section */}
        <section className="mono-grid-bg relative overflow-hidden border-b border-zinc-200/80 dark:border-neutral-800/80">
          {/* Subtle monochrome ambient breathing glow */}
          <motion.div
            aria-hidden="true"
            animate={{ opacity: [0.45, 0.75, 0.45], scale: [0.98, 1.03, 0.98] }}
            transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute -top-32 left-1/2 h-[420px] w-[760px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.06)_0%,transparent_70%)] blur-2xl dark:bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.07)_0%,transparent_70%)]"
          />

          <div className="relative mx-auto max-w-6xl px-4 pt-16 pb-20 sm:px-8 sm:pt-24 sm:pb-28">
            <div className="mx-auto max-w-3xl text-center">
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.972 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.65, delay: 0.06, ease: E_REVEAL }}
                className="mb-6 inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-600 shadow-2xs dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-400"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-black dark:bg-white" />
                CRM · Scheduling · Billing · Analytics
              </motion.div>

              {/* Behaviour A: Masked line rise (the signature move) */}
              <h1 className="text-4xl font-semibold tracking-[-0.03em] text-black sm:text-6xl sm:leading-[1.06] dark:text-white">
                <span className="block overflow-hidden pt-[0.12em] -mt-[0.12em] pb-[0.06em]">
                  <motion.span
                    className="block will-change-transform"
                    initial={{ y: "105%" }}
                    animate={{ y: "0%" }}
                    transition={{ duration: 1.05, delay: 0.12, ease: E_REVEAL }}
                  >
                    One calm workspace for
                  </motion.span>
                </span>
                <span className="block overflow-hidden pt-[0.12em] -mt-[0.12em] pb-[0.08em]">
                  <motion.span
                    className="block will-change-transform"
                    initial={{ y: "105%" }}
                    animate={{ y: "0%" }}
                    transition={{ duration: 1.05, delay: 0.22, ease: E_REVEAL }}
                  >
                    your entire business motion.
                  </motion.span>
                </span>
              </h1>

              {/* Behaviour B: Lift + focus pull (blur settling to 0) */}
              <motion.p
                initial={{ opacity: 0, y: 14, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                transition={{ duration: 0.85, delay: 0.58, ease: E_REVEAL }}
                className="mx-auto mt-6 max-w-2xl text-base leading-7 text-zinc-600 will-change-transform sm:text-lg dark:text-zinc-400"
              >
                Manage customers, schedule jobs, convert quotations into GST-ready
                invoices, record partial payments, and export financial reports —
                all with spreadsheet speed and zero clutter.
              </motion.p>

              {/* Behaviour C: Settle (rise + small scale) */}
              <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.972 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.7, delay: 0.9, ease: E_REVEAL }}
                >
                  <InteractiveHoverLink
                    href="/signup"
                    text="Start for free"
                    className="px-7 py-3 text-sm"
                  />
                </motion.div>
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.972 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.7, delay: 0.97, ease: E_REVEAL }}
                >
                  <InteractiveHoverLink
                    href="/login"
                    text="Log in to workspace"
                    className="px-7 py-3 text-sm"
                  />
                </motion.div>
              </div>

              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 1.04, ease: E_SOFT }}
                className="mt-4 text-xs text-zinc-500 dark:text-zinc-500"
              >
                Multi-tenant isolated workspace · Branded PDF exports · Multi-currency ready
              </motion.p>
            </div>

            {/* Interactive Folk-Style Workspace Preview Frame */}
            <motion.div
              id="workspace-preview"
              initial={{ opacity: 0, y: 22, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.95, delay: 1.08, ease: E_REVEAL }}
              className="mt-14 sm:mt-16"
            >
              <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl shadow-black/5 dark:border-neutral-800 dark:bg-[#0b0b0b] dark:shadow-black/60">
                {/* Mock Browser Chrome */}
                <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50/80 px-4 py-2.5 dark:border-neutral-800 dark:bg-[#111111]">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-neutral-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-neutral-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-neutral-700" />
                  </div>
                  <span className="rounded-md border border-zinc-200 bg-white px-3 py-0.5 font-mono text-[11px] text-zinc-500 dark:border-neutral-800 dark:bg-black dark:text-zinc-400">
                    beaconix.app / workspace
                  </span>
                  <span className="text-[11px] font-medium text-zinc-400">
                    Live Preview
                  </span>
                </div>

                {/* Folk-Style Sidebar + Table Canvas + Contextual Detail Card */}
                <div className="grid md:grid-cols-12">
                  {/* Minimal Left Sidebar */}
                  <aside className="border-b border-zinc-200 bg-zinc-50/60 p-4 md:col-span-3 md:border-r md:border-b-0 dark:border-neutral-800 dark:bg-[#080808]">
                    <div className="mb-4 flex items-center gap-2">
                      <BeaconixLogo className="h-6 w-6" />
                      <span className="text-xs font-semibold text-black dark:text-white">
                        Beaconix HQ
                      </span>
                    </div>

                    <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                      Views
                    </p>
                    <div className="flex gap-1 md:flex-col">
                      {(
                        [
                          { id: "customers", label: "Customers" },
                          { id: "jobs", label: "Jobs & Schedule" },
                          { id: "invoices", label: "Invoices" },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveTab(item.id)}
                          className={`flex-1 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition md:flex-none ${activeTab === item.id
                            ? "bg-black text-white dark:bg-white dark:text-black"
                            : "text-zinc-600 hover:bg-zinc-200/70 hover:text-black dark:text-zinc-400 dark:hover:bg-neutral-900 dark:hover:text-white"
                            }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    <div className="mt-5 hidden border-t border-zinc-200 pt-4 md:block dark:border-neutral-800">
                      <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                        Finance
                      </p>
                      <div className="space-y-1 px-2 text-xs text-zinc-500 dark:text-zinc-500">
                        <p>Quotations</p>
                        <p>Payments & Receipts</p>
                        <p>Reports & Aging</p>
                        <p>Business Profile</p>
                      </div>
                    </div>
                  </aside>

                  {/* Main Spreadsheet-Style Canvas */}
                  <div className="p-4 sm:p-5 md:col-span-6">
                    <div className="mb-4 flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-semibold capitalize text-black dark:text-white">
                          {activeTab === "jobs" ? "Jobs & Schedule" : activeTab}
                        </h2>
                        <p className="text-[11px] text-zinc-500">
                          4 active records · synced with Supabase RLS
                        </p>
                      </div>
                      <span className="rounded-md bg-black px-2.5 py-1 text-[11px] font-medium text-white dark:bg-white dark:text-black">
                        + New
                      </span>
                    </div>

                    <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-neutral-800">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-zinc-200 bg-zinc-50 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-400">
                          <tr>
                            {tableHeaders[activeTab].map((h) => (
                              <th key={h} className="px-3 py-2">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100 dark:divide-neutral-900">
                          {PREVIEW_ROWS[activeTab].map((row) => (
                            <tr
                              key={row.col1}
                              className="transition hover:bg-zinc-50 dark:hover:bg-neutral-900/60"
                            >
                              <td className="px-3 py-2.5 font-medium text-black dark:text-white">
                                {row.col1}
                              </td>
                              <td className="px-3 py-2.5 text-zinc-500 dark:text-zinc-400">
                                {row.col2}
                              </td>
                              <td className="px-3 py-2.5">
                                <span
                                  className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] font-medium tracking-wide ${pillToneClass(
                                    row.statusTone
                                  )}`}
                                >
                                  <span
                                    aria-hidden="true"
                                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${row.statusTone === "success"
                                      ? "bg-emerald-500"
                                      : row.statusTone === "warn"
                                        ? "bg-amber-500"
                                        : row.statusTone === "danger"
                                          ? "bg-red-500"
                                          : "bg-zinc-500 dark:bg-zinc-400"
                                      }`}
                                  />
                                  {row.status}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-zinc-700 dark:text-zinc-300">
                                {row.col4}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Contextual Side Panel (Folk-style inspector) */}
                  <aside className="border-t border-zinc-200 bg-zinc-50/40 p-4 sm:p-5 md:col-span-3 md:border-t-0 md:border-l dark:border-neutral-800 dark:bg-[#0d0d0d]">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                      Snapshot
                    </p>
                    <p className="mt-1.5 text-sm font-semibold text-black dark:text-white">
                      Apex Electrical Works
                    </p>
                    <p className="text-[11px] text-zinc-500">GSTIN Verified Format · INR</p>

                    <div className="mt-4 space-y-2.5 border-t border-zinc-200 pt-4 text-xs dark:border-neutral-800">
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-500">Collected</span>
                        <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                          INR 48,500
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-500">Outstanding</span>
                        <span className="font-mono font-semibold tabular-nums text-black dark:text-white">
                          INR 12,000
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-500">Completion</span>
                        <span className="font-mono font-semibold tabular-nums text-black dark:text-white">
                          92%
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 rounded-lg border border-zinc-200 bg-white p-3 text-[11px] text-zinc-600 dark:border-neutral-800 dark:bg-black dark:text-zinc-400">
                      <p className="font-medium text-black dark:text-white">
                        Immutable Issuer Snapshot
                      </p>
                      <p className="mt-1 leading-relaxed">
                        Every issued quotation, invoice, and receipt locks your
                        logo, GSTIN, and bank details permanently.
                      </p>
                    </div>
                  </aside>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Modular Bento Features Section — ReactHive CardDeal */}
        <CardDeal
          id="features"
          cards={MODULAR_DEAL_CARDS}
          columns={3}
          aspect={0.78}
          radius={20}
          length={3.4}
          tint="var(--card-deal-tint)"
          tintInk="var(--card-deal-tint-ink)"
          shade="var(--card-deal-shade)"
          curl={95}
          headroom={0.14}
          footroom={0.1}
          className="scroll-mt-14 [--card-deal-shade:#d4d4d8] [--card-deal-tint:#e4e4e7] [--card-deal-tint-ink:#09090b] dark:[--card-deal-shade:#09090b] dark:[--card-deal-tint:#27272a] dark:[--card-deal-tint-ink:#fafafa]"
        >
          {/* Atmospheric monochrome stage (light in white theme, dark in dark theme) */}
          <div className="absolute inset-0 bg-[#fafafa] dark:bg-[#070709]" />
          <div
            className="absolute inset-x-[-20%] bottom-0 h-[110svh]"
            style={{
              opacity: "calc(0.12 + var(--form) * 0.88)",
              translate: "0 calc((1 - var(--form)) * 18svh)",
            }}
          >
            <div className="absolute inset-0 bg-[radial-gradient(55%_62%_at_50%_100%,rgba(9,9,11,0.14)_0%,rgba(63,63,70,0.09)_26%,rgba(161,161,170,0.08)_50%,transparent_94%)] dark:bg-[radial-gradient(55%_62%_at_50%_100%,rgba(255,255,255,0.22)_0%,rgba(161,161,170,0.16)_24%,rgba(63,63,70,0.18)_48%,rgba(24,24,27,0.35)_74%,transparent_96%)]" />
          </div>
          <div
            className="absolute inset-x-0 bottom-0 h-[22svh] bg-gradient-to-b from-transparent via-white/70 to-white dark:via-black/40 dark:to-[#080808]"
            style={{ opacity: "clamp(0, (var(--form) - 0.65) * 2.8, 1)" }}
          />

          {/* Intro headline + interactive 3D desk worker that lifts, blurs, and fades as the first card deals in */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 pb-[2svh] text-center sm:px-8">
            <div
              className="w-full max-w-3xl"
              style={{
                opacity: "clamp(0, 1 - (var(--p) - 0.01) * 11, 1)",
                translate: "0 calc(clamp(0, var(--p) - 0.01, 0.1) * -60svh)",
                filter: "blur(calc(clamp(0, var(--p) - 0.01, 0.1) * 60px))",
              }}
            >
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-zinc-500 dark:text-zinc-400">
                Modular by design
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-balance text-black sm:text-5xl dark:text-white">
                Everything you need to run operations — nothing you don&apos;t.
              </h2>
              <p className="mt-3 text-xs font-medium tracking-wide text-zinc-500 dark:text-zinc-400">
                Scroll to deal the modules
              </p>
              <DeskWorkerScene />
            </div>
          </div>
        </CardDeal>

        {/* 3-Step Workflow Strip */}
        <section
          id="workflow"
          className="border-y border-zinc-200 bg-white py-20 dark:border-neutral-800 dark:bg-[#080808]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-8">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                Built for speed
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-black dark:text-white">
                From first customer to paid receipt in three calm steps.
              </h2>
            </div>

            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {[
                {
                  step: "Step 01",
                  title: "Organize customers & jobs",
                  body: "Capture every client, schedule upcoming fieldwork on the calendar, and keep pending jobs visible at a glance.",
                },
                {
                  step: "Step 02",
                  title: "Issue branded quotes & invoices",
                  body: "Pre-fill your default currency and terms automatically, preview PDFs instantly, and lock immutable snapshots on send.",
                },
                {
                  step: "Step 03",
                  title: "Collect & reconcile with clarity",
                  body: "Record payments against open balances, issue receipts, and export clean CSV or PDF reports anytime.",
                },
              ].map((w) => (
                <div
                  key={w.step}
                  className="rounded-2xl border border-zinc-200 bg-[#fafafa] p-6 dark:border-neutral-800 dark:bg-[#0d0d0d]"
                >
                  <span className="inline-block rounded-md bg-black px-2.5 py-0.5 font-mono text-[11px] font-medium text-white dark:bg-white dark:text-black">
                    {w.step}
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-black dark:text-white">
                    {w.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {w.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Testimonials Marquee */}
        <TestimonialsSection
          eyebrow="Trusted by service teams"
          title="Built for teams that run on clarity, not spreadsheets."
          description="See how service contractors, agencies, and field teams manage jobs, GST invoices, and receivables in one calm workspace."
          testimonials={[
            {
              author: {
                name: "Rohan Deshmukh",
                handle: "Apex Electrical Works · Pune",
                initials: "RD",
              },
              text: "Converting accepted quotations straight into GST-ready invoices cut our weekly billing time in half. Every client gets a clean branded PDF in seconds.",
            },
            {
              author: {
                name: "Meera Nair",
                handle: "Solstice Solar Systems · Bengaluru",
                initials: "MN",
              },
              text: "The visual job calendar and slide-over day drawer keep all 14 field technicians on schedule. Overdue alerts catch delays before clients ever have to call.",
            },
            {
              author: {
                name: "Arjun Malhotra",
                handle: "Malhotra Infra Builders · Delhi",
                initials: "AM",
              },
              text: "Partial payment tracking with historical receipt PDFs solved our biggest accounting headache. Reversing an entry leaves a clean audit trail automatically.",
            },
            {
              author: {
                name: "Priya Kulkarni",
                handle: "Kulkarni HVAC Services · Mumbai",
                initials: "PK",
              },
              text: "Multi-currency isolation and aging bucket reports give us exact receivable visibility every Monday morning — no more manual Excel reconciliation.",
            },
            {
              author: {
                name: "Vikram Sethi",
                handle: "Northstar Facility Care · Gurgaon",
                initials: "VS",
              },
              text: "Locking our logo, GSTIN, and bank details into immutable snapshots on issued invoices means we can update company branding without ever breaking old records.",
            },
            {
              author: {
                name: "Ananya Verma",
                handle: "Craftline Interiors · Hyderabad",
                initials: "AV",
              },
              text: "Beaconix feels fast and focused. Everything from customer pipelines to payment receipts lives in one minimal monochrome workspace our whole team enjoys using.",
            },
          ]}
        />

        {/* Interactive Isometric Architecture Block */}
        <BeaconixCoreCube />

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
                { label: "Workspace", href: "#workspace-preview" },
                { label: "Features", href: "#features" },
                { label: "Workflow", href: "#workflow" },
                { label: "Start for free", href: "/signup" },
              ],
            },
            {
              title: "Account",
              links: [
                { label: "Log in", href: "/login" },
                { label: "Sign up", href: "/signup" },
                { label: "Reports", href: "/reports" },
                { label: "Business Settings", href: "/settings/business" },
              ],
            },
          ]}
        />
      </div>
    </MotionConfig>
  );
}
