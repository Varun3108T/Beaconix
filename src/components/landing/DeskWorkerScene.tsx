"use client";

import { useState, useRef, useEffect } from "react";
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
} from "motion/react";
import LaptopWorkspaceModal from "@/components/landing/LaptopWorkspaceModal";

const ACTIVITY_POOL = [
  { badge: "CRM · Live", status: "Updating Apex Electrical Works" },
  { badge: "Schedule · Synced", status: "Assigning 10:30 AM site visit" },
  { badge: "Billing · GST Ready", status: "Converting QT-0018 → INV-0042" },
  { badge: "Receivables · Exact", status: "Recording UPI partial receipt" },
  { badge: "CRM · Onboarding", status: "Adding Kestrel Logistics Pvt Ltd" },
  { badge: "Invoices · Sent", status: "Dispatching INV-0045 to Vanguard" },
  { badge: "Schedule · Field", status: "Confirming Meridian HVAC visit" },
  { badge: "Snapshot · Locked", status: "Sealing GST PDF for INV-0047" },
  { badge: "Payments · NEFT", status: "Reconciling ₹28,400 bank payout" },
  { badge: "Quotations · Draft", status: "Preparing QT-0024 for Orion Build" },
  { badge: "Jobs · Completed", status: "Closing Solstice Solar inspection" },
  { badge: "Reports · Live", status: "Updating Q4 collection ledger" },
] as const;

const METRIC_POOL = [
  { label: "Active Clients", value: "56" },
  { label: "Invoice Total", value: "₹10,620" },
  { label: "Open Jobs", value: "14" },
  { label: "Completion", value: "94%" },
  { label: "Collected Today", value: "₹34,810" },
  { label: "Monthly Billed", value: "₹2.4L" },
  { label: "Pending Quotes", value: "7" },
  { label: "Paid Invoices", value: "42" },
  { label: "Scheduled Visits", value: "9" },
  { label: "Decimal Drift", value: "₹0.00" },
  { label: "Collection Rate", value: "96.4%" },
  { label: "GST Matched", value: "100%" },
] as const;

const PILL_POOL = [
  { tag: "Pipeline", detail: "4 open jobs" },
  { tag: "Calendar", detail: "M / W / D live" },
  { tag: "Snapshot", detail: "PDF locked" },
  { tag: "Reports", detail: "0.00 drift" },
  { tag: "Tenant", detail: "RLS isolated" },
  { tag: "Billing", detail: "18% GST auto" },
  { tag: "Receipts", detail: "UPI instant" },
  { tag: "Dispatch", detail: "3 teams active" },
  { tag: "Ledger", detail: "Reconciled" },
  { tag: "CRM", detail: "56 verified" },
] as const;

function pickRandomNext(current: number, length: number): number {
  if (length <= 1) return 0;
  let next = Math.floor(Math.random() * length);
  if (next === current) {
    next = (current + 1 + Math.floor(Math.random() * (length - 1))) % length;
  }
  return next;
}

export default function DeskWorkerScene() {
  const [indices, setIndices] = useState({ activity: 2, metric: 1, pill: 2 });
  const [laptopOpen, setLaptopOpen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (reduceMotion || laptopOpen) return;
    const id = window.setInterval(() => {
      setIndices((prev) => ({
        activity: pickRandomNext(prev.activity, ACTIVITY_POOL.length),
        metric: pickRandomNext(prev.metric, METRIC_POOL.length),
        pill: pickRandomNext(prev.pill, PILL_POOL.length),
      }));
    }, 3200);
    return () => window.clearInterval(id);
  }, [reduceMotion, laptopOpen]);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);

  const smoothX = useSpring(rawX, { stiffness: 160, damping: 24 });
  const smoothY = useSpring(rawY, { stiffness: 160, damping: 24 });

  // Subtle 3D tilt on the desk render
  const rotateY = useTransform(smoothX, [-1, 1], [-8, 8]);
  const rotateX = useTransform(smoothY, [-1, 1], [6, -6]);

  // Deeper counter-parallax for floating UI cards so they feel genuinely 3D
  const floatLeftX = useTransform(smoothX, [-1, 1], [14, -14]);
  const floatLeftY = useTransform(smoothY, [-1, 1], [10, -10]);
  const floatRightX = useTransform(smoothX, [-1, 1], [-16, 16]);
  const floatRightY = useTransform(smoothY, [-1, 1], [-10, 10]);

  const currentActivity = ACTIVITY_POOL[indices.activity] ?? ACTIVITY_POOL[0];
  const currentMetric = METRIC_POOL[indices.metric] ?? METRIC_POOL[0];
  const currentPill = PILL_POOL[indices.pill] ?? PILL_POOL[0];

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduceMotion || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    rawX.set(nx);
    rawY.set(ny);
  };

  const handlePointerLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  const openLaptop = () => {
    if (stageRef.current?.closest("[data-dealing='true']")) return;
    setLaptopOpen(true);
  };

  return (
    <>
      <div
        ref={stageRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={openLaptop}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openLaptop();
          }
        }}
        aria-label="Click to zoom into the laptop screen and explore the live Beaconix workspace"
        className="pointer-events-auto group relative mx-auto mt-6 w-full max-w-[560px] cursor-pointer select-none focus-visible:outline-none group-data-[dealing=true]/deal:pointer-events-none sm:mt-8"
        style={{ perspective: 1000 }}
      >
        {/* Subtle breathing monitor aura behind the 3D scene */}
        <motion.div
          aria-hidden="true"
          animate={
            reduceMotion
              ? undefined
              : { opacity: [0.35, 0.65, 0.35], scale: [0.96, 1.04, 0.96] }
          }
          transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute top-1/2 left-1/2 h-44 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.08)_0%,transparent_70%)] blur-2xl dark:bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.12)_0%,transparent_70%)]"
        />

        {/* 3D Tilting Desk Character Layer */}
        <motion.div
          style={{
            rotateX: reduceMotion ? 0 : rotateX,
            rotateY: reduceMotion ? 0 : rotateY,
            transformStyle: "preserve-3d",
          }}
          className="relative mx-auto flex items-center justify-center"
        >
          <motion.div
            animate={
              reduceMotion
                ? undefined
                : {
                    y: [0, -5, 0],
                  }
            }
            transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
            className="relative w-full overflow-hidden rounded-2xl"
            style={{
              maskImage:
                "radial-gradient(ellipse 84% 84% at 50% 50%, #000 62%, transparent 100%)",
              WebkitMaskImage:
                "radial-gradient(ellipse 84% 84% at 50% 50%, #000 62%, transparent 100%)",
            }}
          >
            {/* Light-theme seamless 3D render */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/desk-worker-light.jpg"
              alt="3D person sitting at a minimalist desk working on Beaconix"
              draggable={false}
              className="block h-auto w-full object-contain dark:hidden"
            />

            {/* Dark-theme seamless 3D render */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/desk-worker-dark.jpg"
              alt="3D person sitting at a minimalist desk working on Beaconix"
              draggable={false}
              className="hidden h-auto w-full object-contain dark:block"
            />
          </motion.div>

          {/* Floating Live Beaconix Micro-Card — Top Left (independently randomized) */}
          <motion.div
            style={{
              x: reduceMotion ? 0 : floatLeftX,
              y: reduceMotion ? 0 : floatLeftY,
            }}
            animate={reduceMotion ? undefined : { y: [0, -6, 0] }}
            transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute top-3 left-1 hidden rounded-xl border border-zinc-200/90 bg-white/90 px-3 py-2 text-left shadow-lg shadow-black/5 backdrop-blur-md sm:block dark:border-neutral-800 dark:bg-neutral-950/90 dark:shadow-black/50"
          >
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <AnimatePresence mode="wait">
                <motion.span
                  key={`badge-${indices.activity}`}
                  initial={reduceMotion ? false : { opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -3 }}
                  transition={{ duration: 0.18 }}
                  className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  {currentActivity.badge}
                </motion.span>
              </AnimatePresence>
            </div>
            <AnimatePresence mode="wait">
              <motion.p
                key={`status-${indices.activity}`}
                initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                className="mt-1 text-xs font-medium text-zinc-900 dark:text-zinc-100"
              >
                {currentActivity.status}
              </motion.p>
            </AnimatePresence>
          </motion.div>

          {/* Floating Live Beaconix Micro-Card — Top Right (independently randomized) */}
          <motion.div
            style={{
              x: reduceMotion ? 0 : floatRightX,
              y: reduceMotion ? 0 : floatRightY,
            }}
            animate={reduceMotion ? undefined : { y: [0, 6, 0] }}
            transition={{
              duration: 4.2,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.4,
            }}
            className="pointer-events-none absolute top-5 right-1 hidden rounded-xl border border-zinc-200/90 bg-white/90 px-3 py-2 text-left shadow-lg shadow-black/5 backdrop-blur-md sm:block dark:border-neutral-800 dark:bg-neutral-950/90 dark:shadow-black/50"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={`metric-${indices.metric}`}
                initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduceMotion ? undefined : { opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.2 }}
              >
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  {currentMetric.label}
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold tracking-tight text-black dark:text-white">
                  {currentMetric.value}
                </p>
              </motion.div>
            </AnimatePresence>
          </motion.div>

          {/* Floating Live Beaconix Micro-Card — Bottom Right (independently randomized) */}
          <motion.div
            style={{
              x: reduceMotion ? 0 : floatRightX,
            }}
            animate={reduceMotion ? undefined : { y: [0, -4, 0] }}
            transition={{
              duration: 4.5,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.8,
            }}
            className="pointer-events-none absolute right-3 bottom-3 hidden items-center gap-2 rounded-full border border-zinc-200/90 bg-white/90 px-3 py-1 text-[11px] font-medium text-zinc-800 shadow-md shadow-black/5 backdrop-blur-md sm:inline-flex dark:border-neutral-800 dark:bg-neutral-950/90 dark:text-zinc-200 dark:shadow-black/50"
          >
            <AnimatePresence mode="wait">
              <motion.span
                key={`pill-${indices.pill}`}
                initial={reduceMotion ? false : { opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -3 }}
                transition={{ duration: 0.18 }}
                className="inline-flex items-center gap-2"
              >
                <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  {currentPill.tag}
                </span>
                <span className="text-zinc-300 dark:text-neutral-700">·</span>
                <span>{currentPill.detail}</span>
              </motion.span>
            </AnimatePresence>
          </motion.div>

          {/* Subtle hover affordance pill */}
          <div className="pointer-events-none absolute bottom-3 left-3 hidden items-center gap-1.5 rounded-full border border-zinc-200/90 bg-white/90 px-3 py-1 font-mono text-[10px] font-medium text-zinc-700 opacity-85 shadow-sm backdrop-blur-md transition-all duration-300 group-hover:scale-105 group-hover:border-black group-hover:text-black group-hover:opacity-100 sm:inline-flex dark:border-neutral-800 dark:bg-neutral-950/90 dark:text-zinc-300 dark:group-hover:border-white dark:group-hover:text-white">
            <span>Click to inspect workspace ↗</span>
          </div>
        </motion.div>
      </div>

      <LaptopWorkspaceModal
        open={laptopOpen}
        onClose={() => setLaptopOpen(false)}
      />
    </>
  );
}
