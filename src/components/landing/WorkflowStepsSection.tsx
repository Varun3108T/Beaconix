"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Calendar, Lock, Check, FileText, ArrowRight, Receipt } from "lucide-react";

const WORKFLOW_STEPS = [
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
] as const;

const DAYS = [
  { label: "Mon", num: "08" },
  { label: "Tue", num: "09" },
  { label: "Wed", num: "10" },
  { label: "Thu", num: "11" },
  { label: "Fri", num: "12" },
];

function StepOneVisual({ active, reduced }: { active: boolean; reduced: boolean }) {
  const [slotIdx, setSlotIdx] = useState(2);

  useEffect(() => {
    if (!active || reduced) return;
    const t = window.setTimeout(() => setSlotIdx((s) => (s === 2 ? 3 : 2)), 1400);
    return () => window.clearTimeout(t);
  }, [active, reduced]);

  const activeJob =
    slotIdx === 2
      ? { client: "Apex Electrical Works", time: "10:30 AM · Switchgear audit" }
      : { client: "Vanguard Interiors", time: "02:00 PM · Lighting fitout" };

  return (
    <div className="mono-grid-bg relative flex h-36 flex-col justify-between overflow-hidden rounded-xl border border-zinc-200/80 bg-white p-3.5 dark:border-neutral-800/90 dark:bg-[#070709]">
      {/* Mini 5-day calendar strip */}
      <div className="grid grid-cols-5 gap-1.5">
        {DAYS.map((d, i) => {
          const isSelected = i === slotIdx;
          return (
            <button
              key={d.num}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSlotIdx(i);
              }}
              className={`flex cursor-pointer flex-col items-center rounded-lg border py-1.5 transition-colors ${
                isSelected
                  ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
                  : "border-zinc-200/80 bg-[#fafafa] text-zinc-500 hover:border-zinc-400 dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-400"
              }`}
            >
              <span className="font-mono text-[9px] uppercase">{d.label}</span>
              <span className="font-mono text-[11px] font-semibold">{d.num}</span>
            </button>
          );
        })}
      </div>

      {/* Snapping client job chip */}
      <AnimatePresence mode="wait">
        <motion.div
          key={slotIdx}
          initial={reduced ? false : { opacity: 0, y: 8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? undefined : { opacity: 0, y: -6, scale: 0.97 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-[#fafafa] px-2.5 py-2 shadow-sm dark:border-neutral-800 dark:bg-neutral-950"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold text-black dark:text-white">
                {activeJob.client}
              </p>
              <p className="truncate font-mono text-[9px] text-zinc-500 dark:text-zinc-400">
                {activeJob.time}
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-zinc-800 dark:text-zinc-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Scheduled
          </span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function StepTwoVisual({ active, reduced }: { active: boolean; reduced: boolean }) {
  const [converted, setConverted] = useState(true);

  useEffect(() => {
    if (!active || reduced) return;
    const t1 = window.setTimeout(() => setConverted(false), 120);
    const t2 = window.setTimeout(() => setConverted(true), 1250);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [active, reduced]);

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        setConverted((c) => !c);
      }}
      className="mono-grid-bg relative flex h-36 cursor-pointer flex-col justify-between overflow-hidden rounded-xl border border-zinc-200/80 bg-white p-3.5 dark:border-neutral-800/90 dark:bg-[#070709]"
    >
      {/* Top transition pill */}
      <div className="flex items-center justify-between">
        <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
          <span
            className={
              !converted
                ? "font-semibold text-black dark:text-white"
                : "line-through opacity-60"
            }
          >
            QT-0018
          </span>
          <ArrowRight className="h-3 w-3" />
          <span
            className={
              converted
                ? "font-semibold text-black dark:text-white"
                : "opacity-50"
            }
          >
            INV-0042
          </span>
        </div>
        <span className="inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          <Lock className="h-2.5 w-2.5" />
          {converted ? "Locked" : "Draft"}
        </span>
      </div>

      {/* Morphing Document Card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={converted ? "invoice" : "quote"}
          initial={reduced ? false : { opacity: 0, y: 8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? undefined : { opacity: 0, y: -8, scale: 0.96 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="relative overflow-hidden rounded-lg border border-zinc-200 bg-[#fafafa] p-2.5 shadow-sm dark:border-neutral-800 dark:bg-neutral-950"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="h-3.5 w-3.5 text-zinc-600 dark:text-zinc-400" />
              <div>
                <p className="font-mono text-[11px] font-semibold text-black dark:text-white">
                  {converted ? "INV-0042 · GST PDF" : "QT-0018 · Quotation"}
                </p>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                  {converted ? "Immutable brand snapshot" : "18% GST · Net 15 terms"}
                </p>
              </div>
            </div>
            <p className="font-mono text-xs font-bold tabular-nums text-black dark:text-white">
              ₹10,620
            </p>
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-neutral-800">
            <motion.div
              initial={reduced ? false : { width: converted ? "35%" : "0%" }}
              animate={{ width: converted ? "100%" : "45%" }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="h-full rounded-full bg-black dark:bg-white"
            />
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function StepThreeVisual({ active, reduced }: { active: boolean; reduced: boolean }) {
  const [settled, setSettled] = useState(true);

  useEffect(() => {
    if (!active || reduced) return;
    const t1 = window.setTimeout(() => setSettled(false), 120);
    const t2 = window.setTimeout(() => setSettled(true), 1250);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [active, reduced]);

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        setSettled((s) => !s);
      }}
      className="mono-grid-bg relative flex h-36 cursor-pointer flex-col justify-between overflow-hidden rounded-xl border border-zinc-200/80 bg-white p-3.5 dark:border-neutral-800/90 dark:bg-[#070709]"
    >
      {/* Balance header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Open Balance
          </p>
          <AnimatePresence mode="wait">
            <motion.p
              key={settled ? "zero" : "due"}
              initial={reduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.22 }}
              className="font-mono text-base font-bold tracking-tight tabular-nums text-black dark:text-white"
            >
              {settled ? "₹0.00" : "₹10,620.00"}
            </motion.p>
          </AnimatePresence>
        </div>

        <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-zinc-900 dark:text-zinc-100">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              settled ? "bg-emerald-500" : "bg-amber-500"
            }`}
          />
          {settled ? "Paid" : "Pending"}
        </span>
      </div>

      {/* Receipt settlement card */}
      <div className="rounded-lg border border-zinc-200 bg-[#fafafa] px-2.5 py-2 shadow-sm dark:border-neutral-800 dark:bg-neutral-950">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {settled ? (
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-black text-white dark:bg-white dark:text-black">
                <Check className="h-2.5 w-2.5" />
              </span>
            ) : (
              <Receipt className="h-3.5 w-3.5 text-zinc-500" />
            )}
            <span className="font-mono text-[10px] font-semibold text-black dark:text-white">
              {settled ? "RCPT-108 · UPI Settled" : "Awaiting UPI / NEFT"}
            </span>
          </div>
          <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
            {settled ? "0.00 drift" : "INV-0042"}
          </span>
        </div>
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-neutral-800">
          <motion.div
            animate={{ width: settled ? "100%" : "28%" }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="h-full rounded-full bg-black dark:bg-white"
          />
        </div>
      </div>
    </div>
  );
}

export default function WorkflowStepsSection() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduceMotion = useReducedMotion() ?? false;

  useEffect(() => {
    if (reduceMotion || paused) return;
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % WORKFLOW_STEPS.length);
    }, 4200);
    return () => window.clearInterval(id);
  }, [reduceMotion, paused]);

  return (
    <section
      id="workflow"
      className="border-y border-zinc-200 bg-white py-20 dark:border-neutral-800 dark:bg-[#080808]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
              Built for speed
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-black dark:text-white">
              From first customer to paid receipt in three calm steps.
            </h2>
          </div>

          {/* Subtle step indicator dots */}
          <div className="hidden items-center gap-1.5 md:flex">
            {WORKFLOW_STEPS.map((w, idx) => (
              <button
                key={w.step}
                type="button"
                onClick={() => setActiveIdx(idx)}
                aria-label={`Focus ${w.step}`}
                className={`h-1.5 cursor-pointer rounded-full transition-all duration-300 ${
                  idx === activeIdx
                    ? "w-7 bg-black dark:bg-white"
                    : "w-1.5 bg-zinc-300 hover:bg-zinc-500 dark:bg-neutral-700"
                }`}
              />
            ))}
          </div>
        </div>

        <div
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          className="relative mt-10 grid gap-6 md:grid-cols-3"
        >
          {WORKFLOW_STEPS.map((w, idx) => {
            const isActive = idx === activeIdx;
            return (
              <div
                key={w.step}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
                className={`group relative cursor-pointer overflow-hidden rounded-2xl border p-5 transition-all duration-300 sm:p-6 ${
                  isActive
                    ? "border-black/80 bg-[#fafafa] shadow-lg shadow-black/5 dark:border-white/50 dark:bg-[#0f0f11] dark:shadow-black/50"
                    : "border-zinc-200 bg-[#fafafa]/80 hover:border-zinc-300 dark:border-neutral-800 dark:bg-[#0d0d0d] dark:hover:border-neutral-700"
                }`}
              >
                {/* Animated active top progress rail */}
                {isActive && !reduceMotion && (
                  <motion.div
                    key={`bar-${activeIdx}-${paused ? "p" : "r"}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: paused ? 0.35 : 4.2, ease: "linear" }}
                    style={{ transformOrigin: "left center" }}
                    className="pointer-events-none absolute top-0 right-0 left-0 h-[2px] bg-black dark:bg-white"
                  />
                )}

                {/* Mini Live Micro-UI Stage */}
                {idx === 0 && (
                  <StepOneVisual active={isActive} reduced={reduceMotion} />
                )}
                {idx === 1 && (
                  <StepTwoVisual active={isActive} reduced={reduceMotion} />
                )}
                {idx === 2 && (
                  <StepThreeVisual active={isActive} reduced={reduceMotion} />
                )}

                {/* Step Copy */}
                <div className="mt-5 flex items-center justify-between">
                  <span className="inline-block rounded-md bg-black px-2.5 py-0.5 font-mono text-[11px] font-medium text-white dark:bg-white dark:text-black">
                    {w.step}
                  </span>
                  {idx < 2 && (
                    <ArrowRight
                      aria-hidden="true"
                      className={`hidden h-3.5 w-3.5 transition-transform duration-300 md:block ${
                        isActive
                          ? "translate-x-0.5 text-black dark:text-white"
                          : "text-zinc-300 dark:text-neutral-700"
                      }`}
                    />
                  )}
                </div>

                <h3 className="mt-3.5 text-base font-semibold text-black dark:text-white">
                  {w.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {w.body}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
