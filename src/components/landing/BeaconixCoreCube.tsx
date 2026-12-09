"use client";

import { useState, useRef, useEffect } from "react";
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useSpring,
  useReducedMotion,
} from "motion/react";

type CoreModuleId = "crm" | "scheduling" | "billing" | "security";

const CORE_MODULES: Array<{
  id: CoreModuleId;
  code: string;
  label: string;
  pillText: string;
  headline: string;
  detail: string;
  metric: string;
}> = [
  {
    id: "crm",
    code: "01 · CRM",
    label: "CRM Core",
    pillText: "RLS · ACTIVE",
    headline: "50+ customer scale with instant search",
    detail:
      "Searchable combobox, status filters, and ScrollStack entry cards keep active pipelines effortless to scan.",
    metric: "100% owner-scoped",
  },
  {
    id: "scheduling",
    code: "02 · SCHED",
    label: "Scheduling",
    pillText: "SYNC · LIVE",
    headline: "Month, week & day views with slide-over drawer",
    detail:
      "Click any date to inspect jobs, toggle completion inline, and catch overdue fieldwork before delays compound.",
    metric: "M / W / D shortcuts",
  },
  {
    id: "billing",
    code: "03 · BILL",
    label: "Billing Engine",
    pillText: "GST · EXACT",
    headline: "Decimal-exact quotations, invoices & partial payments",
    detail:
      "Zero floating-point drift with decimal.js, atomic quote-to-invoice conversion, and historical receipt PDFs.",
    metric: "41 / 41 tests passing",
  },
  {
    id: "security",
    code: "04 · VAULT",
    label: "Tenant Vault",
    pillText: "PDF · LOCKED",
    headline: "Immutable issuer snapshots & PostgreSQL RLS",
    detail:
      "Issued quotations, invoices, and receipts freeze your logo, GSTIN, and bank details permanently inside Supabase RLS.",
    metric: "Multi-tenant isolated",
  },
];

const CUBE_SIZE = 156;
const HALF = CUBE_SIZE / 2;
const BASE_PITCH = -32;
const BASE_YAW = -38;

export default function BeaconixCoreCube() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [pulseKey, setPulseKey] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const useLightweightStage = Boolean(reduceMotion) || isMobile;

  const rotYTarget = useMotionValue(BASE_YAW);
  const rotXTarget = useMotionValue(BASE_PITCH);
  const smoothRotY = useSpring(rotYTarget, { stiffness: 170, damping: 22 });
  const smoothRotX = useSpring(rotXTarget, { stiffness: 170, damping: 22 });

  const snappedStepsRef = useRef(0);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    baseRotY: number;
    baseRotX: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    baseRotY: BASE_YAW,
    baseRotX: BASE_PITCH,
    moved: false,
  });

  const active = CORE_MODULES[activeIndex] ?? CORE_MODULES[0];

  const snapToStep = (nextSteps: number) => {
    snappedStepsRef.current = nextSteps;
    const normalizedIdx = ((nextSteps % 4) + 4) % 4;
    setActiveIndex(normalizedIdx);
    rotYTarget.set(BASE_YAW - nextSteps * 90);
    rotXTarget.set(BASE_PITCH);
    setPulseKey((k) => k + 1);
  };

  const selectIndex = (nextIndex: number) => {
    if (nextIndex === activeIndex) return;
    let delta = nextIndex - activeIndex;
    if (delta > 2) delta -= 4;
    if (delta < -2) delta += 4;
    snapToStep(snappedStepsRef.current + delta);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduceMotion) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      baseRotY: rotYTarget.get(),
      baseRotX: rotXTarget.get(),
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || reduceMotion) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 6) {
      dragRef.current.moved = true;
    }

    const nextY = dragRef.current.baseRotY + dx * 0.65;
    const nextX = Math.max(
      -54,
      Math.min(-10, dragRef.current.baseRotX - dy * 0.35)
    );
    rotYTarget.set(nextY);
    rotXTarget.set(nextX);

    const approxSteps = Math.round((BASE_YAW - nextY) / 90);
    const approxIdx = ((approxSteps % 4) + 4) % 4;
    if (approxIdx !== activeIndex) {
      setActiveIndex(approxIdx);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!dragRef.current.moved) {
      snapToStep(snappedStepsRef.current + 1);
      return;
    }

    const nearestSteps = Math.round((BASE_YAW - rotYTarget.get()) / 90);
    snapToStep(nearestSteps);
  };

  const faceTransforms = [
    `rotateY(0deg) translateZ(${HALF}px)`,
    `rotateY(90deg) translateZ(${HALF}px)`,
    `rotateY(180deg) translateZ(${HALF}px)`,
    `rotateY(270deg) translateZ(${HALF}px)`,
  ];

  return (
    <section
      aria-label="Beaconix Architecture Core"
      className="border-t border-zinc-200/80 bg-[#fafafa] py-20 sm:py-24 dark:border-neutral-800/80 dark:bg-black"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="grid items-center gap-10 overflow-hidden rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-10 lg:grid-cols-12 lg:gap-12 dark:border-neutral-800 dark:bg-[#08080a]">
          {/* Left Column: Copy & Interactive Layer Selector */}
          <div className="lg:col-span-6">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-500 dark:text-zinc-400">
              Beaconix Core Architecture
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-black sm:text-4xl dark:text-white">
              One isolated engine. Built for zero-drift precision.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-zinc-400">
              Every customer record, scheduled job, GST invoice, and payment
              receipt runs inside a single private workspace. Drag the monolith
              freely in 3D or select a layer to snap-spin straight to it.
            </p>

            {/* Interactive Module Selector Pills (pure monochrome, no dots) */}
            <div
              role="tablist"
              aria-label="Beaconix core layers"
              className="mt-6 flex flex-wrap gap-2"
            >
              {CORE_MODULES.map((mod, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => selectIndex(idx)}
                    className={`inline-flex cursor-pointer items-center rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all ${
                      isSelected
                        ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400 hover:text-black dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-300 dark:hover:border-neutral-600 dark:hover:text-white"
                    }`}
                  >
                    {mod.label}
                  </button>
                );
              })}
            </div>

            {/* Active Layer Spec Card */}
            <div className="mt-5 min-h-[124px] rounded-2xl border border-zinc-200/90 bg-zinc-50/70 p-4 sm:p-5 dark:border-neutral-800 dark:bg-[#0e0e11]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={active.id}
                  initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                      {active.code}
                    </span>
                    <span className="font-mono text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                      {active.metric}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-black dark:text-white">
                    {active.headline}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {active.detail}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Right Column: Lightweight Static Fallback on Mobile / Reduced Motion, 3D Cube on Desktop */}
          <div className="lg:col-span-6">
            {useLightweightStage ? (
              <div className="relative flex min-h-[260px] w-full flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200 bg-[#0b0b0e] p-6 text-white dark:border-neutral-800 dark:bg-[#050507]">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-300">
                    {active.code}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-400">
                    {active.pillText}
                  </span>
                </div>
                <div className="my-6">
                  <p className="font-brand text-2xl font-bold tracking-tight text-white">
                    {active.label}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                    {active.detail}
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-white/10 pt-3 font-mono text-[11px] text-zinc-400">
                  <span>Beaconix Workspace</span>
                  <span>{active.metric}</span>
                </div>
              </div>
            ) : (
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              onPointerEnter={() => setIsHovered(true)}
              onPointerLeave={() => setIsHovered(false)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" ||
                  e.key === " " ||
                  e.key === "ArrowRight"
                ) {
                  e.preventDefault();
                  snapToStep(snappedStepsRef.current + 1);
                } else if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  snapToStep(snappedStepsRef.current - 1);
                }
              }}
              aria-label={`Drag or click to rotate Beaconix core cube (currently ${active.label})`}
              className={`group relative flex aspect-[4/4.1] w-full items-center justify-center overflow-hidden rounded-2xl border border-zinc-200 bg-[#0b0b0e] touch-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-neutral-800 dark:bg-[#050507] ${
                isDragging ? "cursor-grabbing" : "cursor-grab"
              }`}
            >
              {/* Isometric Diamond Grid Backdrop */}
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
              >
                <defs>
                  <pattern
                    id="beaconix-iso-grid"
                    width="64"
                    height="37"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M32 0 L64 18.5 L32 37 L0 18.5 Z"
                      fill="none"
                      stroke="rgba(255,255,255,0.065)"
                      strokeWidth="1"
                    />
                  </pattern>
                  <radialGradient
                    id="beaconix-stage-vignette"
                    cx="50%"
                    cy="48%"
                    r="55%"
                  >
                    <stop offset="0%" stopColor="rgba(255,255,255,0.09)" />
                    <stop offset="60%" stopColor="rgba(255,255,255,0.02)" />
                    <stop offset="100%" stopColor="rgba(0,0,0,0)" />
                  </radialGradient>
                </defs>
                <rect
                  width="100%"
                  height="100%"
                  fill="url(#beaconix-iso-grid)"
                />
                <rect
                  width="100%"
                  height="100%"
                  fill="url(#beaconix-stage-vignette)"
                />
              </svg>

              {/* Soft Monochrome Halo behind the Cube */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute h-56 w-56 rounded-full blur-3xl"
                style={{
                  background:
                    "radial-gradient(circle, rgba(255,255,255,0.16) 0%, transparent 72%)",
                }}
              />

              {/* Blueprint Base Plinth + Expanding Monochrome Pulse Ring */}
              <svg
                viewBox="0 0 420 440"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 m-auto h-full w-full max-w-[390px]"
              >
                <defs>
                  <linearGradient
                    id="plinth-top"
                    x1="0%"
                    y1="0%"
                    x2="0%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#18181b" />
                    <stop offset="100%" stopColor="#09090b" />
                  </linearGradient>
                </defs>

                <g opacity="0.94">
                  <polygon
                    points="210,262 350,324 210,386 70,324"
                    fill="url(#plinth-top)"
                    stroke="rgba(255,255,255,0.58)"
                    strokeWidth="1.25"
                  />
                  <polygon
                    points="70,324 210,386 210,428 70,366"
                    fill="#09090c"
                    stroke="rgba(255,255,255,0.58)"
                    strokeWidth="1.25"
                  />
                  <polygon
                    points="350,324 210,386 210,428 350,366"
                    fill="#060608"
                    stroke="rgba(255,255,255,0.58)"
                    strokeWidth="1.25"
                  />
                  <line
                    x1="82"
                    y1="336"
                    x2="198"
                    y2="388"
                    stroke="rgba(255,255,255,0.35)"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                  />
                  <line
                    x1="82"
                    y1="362"
                    x2="198"
                    y2="414"
                    stroke="rgba(255,255,255,0.35)"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                  />
                  <line
                    x1="338"
                    y1="336"
                    x2="222"
                    y2="388"
                    stroke="rgba(255,255,255,0.35)"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                  />
                  <line
                    x1="338"
                    y1="362"
                    x2="222"
                    y2="414"
                    stroke="rgba(255,255,255,0.35)"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                  />
                  {[
                    [82, 336],
                    [82, 362],
                    [198, 388],
                    [198, 414],
                    [222, 388],
                    [222, 414],
                    [338, 336],
                    [338, 362],
                  ].map(([cx, cy], idx) => (
                    <circle
                      key={idx}
                      cx={cx}
                      cy={cy}
                      r="3.2"
                      fill="#09090c"
                      stroke="rgba(255,255,255,0.75)"
                      strokeWidth="1"
                    />
                  ))}

                  {/* Cast shadow under cube */}
                  <polygon
                    points="210,284 294,321 210,358 126,321"
                    fill="rgba(0,0,0,0.68)"
                  />

                  {/* Expanding Monochrome Isometric Pulse Ring on snap */}
                  {!reduceMotion && pulseKey > 0 && (
                    <motion.polygon
                      key={pulseKey}
                      points="210,280 302,321 210,362 118,321"
                      fill="none"
                      stroke="rgba(255,255,255,0.75)"
                      strokeWidth="1.6"
                      style={{ transformOrigin: "210px 321px" }}
                      initial={{ scale: 0.72, opacity: 0.85 }}
                      animate={{ scale: 1.55, opacity: 0 }}
                      transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                    />
                  )}
                </g>
              </svg>

              {/* Draggable CSS 3D Isometric Cube */}
              <div
                className="relative z-20 -mt-16 flex items-center justify-center"
                style={{ perspective: 950 }}
              >
                <motion.div
                  animate={
                    reduceMotion
                      ? undefined
                      : {
                          y: isDragging ? -18 : isHovered ? -10 : [0, -7, 0],
                        }
                  }
                  transition={
                    isDragging || isHovered
                      ? { type: "spring", stiffness: 220, damping: 20 }
                      : { duration: 4.6, repeat: Infinity, ease: "easeInOut" }
                  }
                  style={{ transformStyle: "preserve-3d" }}
                >
                  <motion.div
                    style={{
                      width: CUBE_SIZE,
                      height: CUBE_SIZE,
                      transformStyle: "preserve-3d",
                      position: "relative",
                      rotateX: smoothRotX,
                      rotateY: smoothRotY,
                    }}
                  >
                    {/* Top Face — Sculpted Prism Emblem */}
                    <div
                      className="absolute inset-0 flex items-center justify-center border-[1.5px] border-white/75 bg-[#08080b] shadow-[0_0_24px_rgba(255,255,255,0.12)]"
                      style={{
                        transform: `rotateX(90deg) translateZ(${HALF}px)`,
                        backfaceVisibility: "hidden",
                      }}
                    >
                      <div className="pointer-events-none absolute inset-2 border border-white/25" />
                      <svg
                        viewBox="0 0 100 100"
                        className="h-20 w-20"
                        aria-hidden="true"
                      >
                        <defs>
                          <linearGradient
                            id="cube-top-prism"
                            x1="0%"
                            y1="0%"
                            x2="100%"
                            y2="100%"
                          >
                            <stop offset="0%" stopColor="#d4d4d8" />
                            <stop offset="50%" stopColor="#52525b" />
                            <stop offset="100%" stopColor="#18181b" />
                          </linearGradient>
                        </defs>
                        <polygon
                          points="22,74 52,18 82,42 54,54 78,76 34,82"
                          fill="url(#cube-top-prism)"
                          stroke="rgba(255,255,255,0.5)"
                          strokeWidth="1.2"
                        />
                        <polygon
                          points="34,66 52,32 66,44 46,56"
                          fill="#09090b"
                          stroke="rgba(255,255,255,0.3)"
                          strokeWidth="1"
                        />
                      </svg>
                    </div>

                    {/* Bottom Face */}
                    <div
                      className="absolute inset-0 border border-white/40 bg-[#040406]"
                      style={{
                        transform: `rotateX(-90deg) translateZ(${HALF}px)`,
                      }}
                    />

                    {/* 4 Pure Monochrome Side Faces */}
                    {CORE_MODULES.map((mod, idx) => {
                      const isFront = idx === activeIndex;
                      return (
                        <div
                          key={mod.id}
                          className="absolute inset-0 flex flex-col items-center justify-center gap-3 border-[1.5px] border-white/75 bg-[#060608] p-4 shadow-[inset_0_0_24px_rgba(255,255,255,0.04)]"
                          style={{
                            transform: faceTransforms[idx],
                            backfaceVisibility: "hidden",
                          }}
                        >
                          <div className="pointer-events-none absolute inset-2 border border-white/20" />

                          <div
                            className="inline-flex items-center rounded-full border px-3 py-1 font-mono text-[9px] font-semibold tracking-[0.12em] text-zinc-100 transition-all duration-300"
                            style={{
                              borderColor: isFront
                                ? "rgba(255,255,255,0.65)"
                                : "rgba(255,255,255,0.18)",
                              backgroundColor: "rgba(18,18,22,0.92)",
                              boxShadow: isFront
                                ? "0 0 18px rgba(255,255,255,0.16)"
                                : "none",
                            }}
                          >
                            {mod.pillText}
                          </div>

                          <div className="text-center">
                            <p className="text-sm font-bold tracking-[0.18em] text-white">
                              BEACONIX
                            </p>
                            <p className="mt-1 font-mono text-[9px] tracking-[0.2em] text-zinc-400">
                              {mod.code}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </motion.div>
                </motion.div>
              </div>

              {/* Subtle Interactive Hint */}
              <span className="pointer-events-none absolute right-4 bottom-3.5 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 transition-colors group-hover:text-zinc-300">
                {isDragging ? "Release to snap" : "Drag to rotate · Click to snap"}
              </span>
            </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
