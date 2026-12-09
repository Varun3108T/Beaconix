"use client";

import { useState, useRef, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Search,
  Lock,
  Unlock,
  RotateCcw,
  Check,
  Plus,
  Minus,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";

/**
 * Cursor-tracking monochrome spotlight wrapper inspired by 21st.dev @ibelick/spotlight
 * and @sarmaasis/bento-features.
 */
export function SpotlightFeatureCard({
  children,
  idx,
}: {
  children: ReactNode;
  idx: number;
}) {
  const cardRef = useRef<HTMLElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0, active: false });
  const reduceMotion = useReducedMotion() ?? false;

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (reduceMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    setPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  return (
    <motion.article
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setPos((p) => ({ ...p, active: false }))}
      initial={reduceMotion ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.45,
        delay: 0.1 + idx * 0.05,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200/90 bg-white p-6 transition-colors duration-300 hover:border-zinc-400 sm:p-7 dark:border-neutral-800 dark:bg-[#0b0b0d] dark:hover:border-neutral-600"
    >
      {/* Dynamic cursor-following monochrome spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-2xl transition-opacity duration-300"
        style={{
          opacity: pos.active ? 1 : 0,
          background: `radial-gradient(360px circle at ${pos.x}px ${pos.y}px, rgba(0,0,0,0.045), transparent 65%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px hidden rounded-2xl transition-opacity duration-300 dark:block"
        style={{
          opacity: pos.active ? 1 : 0,
          background: `radial-gradient(360px circle at ${pos.x}px ${pos.y}px, rgba(255,255,255,0.065), transparent 65%)`,
        }}
      />

      <div className="relative z-10 flex h-full flex-col justify-between">
        {children}
      </div>
    </motion.article>
  );
}

/* -------------------------------------------------------------------------- */
/* 01 · Customer CRM & Pipeline — Live Search & Status Toggle                 */
/* -------------------------------------------------------------------------- */
export function CrmDemo() {
  const [query, setQuery] = useState("");
  const [clients, setClients] = useState([
    { id: "1", name: "Apex Electrical", city: "Pune", active: true },
    { id: "2", name: "Vanguard Interiors", city: "Mumbai", active: true },
    { id: "3", name: "Solstice Solar", city: "Bengaluru", active: false },
  ]);

  const filtered = clients.filter((c) =>
    c.name.toLowerCase().includes(query.trim().toLowerCase())
  );
  const activeCount = clients.filter((c) => c.active).length;

  return (
    <div className="mono-grid-bg mt-5 rounded-xl border border-zinc-200/80 bg-[#fafafa] p-3 dark:border-neutral-800 dark:bg-[#070709]">
      <div className="flex items-center justify-between gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3 w-3 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter clients..."
            aria-label="Filter demo clients"
            className="h-7 w-full rounded-lg border border-zinc-200 bg-white pr-2 pl-7 text-[11px] text-black outline-none focus:border-black dark:border-neutral-800 dark:bg-neutral-950 dark:text-white dark:focus:border-white"
          />
        </div>
        <span className="shrink-0 font-mono text-[10px] font-semibold text-zinc-600 dark:text-zinc-400">
          {activeCount}/{clients.length} Active
        </span>
      </div>

      <div className="mt-2.5 space-y-1.5">
        {filtered.map((c) => (
          <div
            key={c.id}
            className="flex items-center justify-between rounded-lg border border-zinc-200/80 bg-white px-2.5 py-1.5 dark:border-neutral-800 dark:bg-neutral-950"
          >
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold text-black dark:text-white">
                {c.name}
              </p>
              <p className="font-mono text-[9px] text-zinc-500">{c.city}</p>
            </div>
            <button
              type="button"
              onClick={() =>
                setClients((prev) =>
                  prev.map((item) =>
                    item.id === c.id ? { ...item, active: !item.active } : item
                  )
                )
              }
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-0.5 text-[10px] font-medium text-zinc-900 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-neutral-900"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  c.active ? "bg-emerald-500" : "bg-zinc-400"
                }`}
              />
              {c.active ? "Active" : "Inactive"}
            </button>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="py-3 text-center font-mono text-[10px] text-zinc-400">
            No matching clients
          </p>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 02 · Visual Job Calendar — Interactive Date & Status Switcher              */
/* -------------------------------------------------------------------------- */
const DEMO_VISITS: Record<
  number,
  { title: string; client: string; time: string }
> = {
  9: { title: "Switchgear Load Audit", client: "Apex Electrical", time: "10:30 AM" },
  10: { title: "Showroom Lighting Fitout", client: "Vanguard Interiors", time: "02:00 PM" },
  11: { title: "Chiller Duct Calibration", client: "Meridian HVAC", time: "09:15 AM" },
  12: { title: "Inverter Commissioning", client: "Solstice Solar", time: "11:45 AM" },
  13: { title: "Preventive Site Check", client: "Northstar Care", time: "04:00 PM" },
};

type VisitStage = "Scheduled" | "In Progress" | "Completed";

export function CalendarDemo() {
  const [day, setDay] = useState(10);
  const [stages, setStages] = useState<Record<number, VisitStage>>({
    9: "In Progress",
    10: "Scheduled",
    11: "Scheduled",
    12: "Completed",
    13: "Scheduled",
  });

  const visit = DEMO_VISITS[day] ?? DEMO_VISITS[10];
  const stage = stages[day] ?? "Scheduled";

  const cycleStage = () => {
    const next: VisitStage =
      stage === "Scheduled"
        ? "In Progress"
        : stage === "In Progress"
        ? "Completed"
        : "Scheduled";
    setStages((prev) => ({ ...prev, [day]: next }));
  };

  return (
    <div className="mono-grid-bg mt-5 rounded-xl border border-zinc-200/80 bg-[#fafafa] p-3 dark:border-neutral-800 dark:bg-[#070709]">
      <div className="grid grid-cols-5 gap-1.5">
        {[
          { d: 9, w: "Tue" },
          { d: 10, w: "Wed" },
          { d: 11, w: "Thu" },
          { d: 12, w: "Fri" },
          { d: 13, w: "Sat" },
        ].map((item) => {
          const selected = day === item.d;
          return (
            <button
              key={item.d}
              type="button"
              onClick={() => setDay(item.d)}
              className={`flex cursor-pointer flex-col items-center rounded-lg border py-1.5 transition-colors ${
                selected
                  ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
                  : "border-zinc-200/80 bg-white text-zinc-600 hover:border-zinc-400 dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-400"
              }`}
            >
              <span className="font-mono text-[9px] uppercase">{item.w}</span>
              <span className="font-mono text-xs font-semibold">{item.d}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={day}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16 }}
          className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-white px-3 py-2 dark:border-neutral-800 dark:bg-neutral-950"
        >
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold text-black dark:text-white">
              {visit.title}
            </p>
            <p className="truncate font-mono text-[9px] text-zinc-500">
              {visit.client} · {visit.time}
            </p>
          </div>
          <button
            type="button"
            onClick={cycleStage}
            title="Click to cycle job stage"
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-zinc-200 px-2 py-0.5 text-[10px] font-medium hover:border-black dark:border-neutral-800 dark:hover:border-white"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                stage === "Completed"
                  ? "bg-emerald-500"
                  : stage === "In Progress"
                  ? "bg-amber-500"
                  : "bg-sky-500"
              }`}
            />
            {stage}
          </button>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 03 · Quotations & 1-Click Convert — Live GST Math + Convert Toggle         */
/* -------------------------------------------------------------------------- */
export function QuotationDemo() {
  const [qty, setQty] = useState(2);
  const [converted, setConverted] = useState(false);

  const unitPrice = 4500;
  const subtotal = qty * unitPrice;
  const gst = Math.round(subtotal * 0.18);
  const total = subtotal + gst;

  return (
    <div className="mono-grid-bg mt-5 rounded-xl border border-zinc-200/80 bg-[#fafafa] p-3 dark:border-neutral-800 dark:bg-[#070709]">
      <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-white px-3 py-2 dark:border-neutral-800 dark:bg-neutral-950">
        <div>
          <p className="font-mono text-[10px] font-semibold text-black dark:text-white">
            {converted ? "INV-0043 · Issued" : "QT-0018 · Switchgear Service"}
          </p>
          <p className="font-mono text-[9px] text-zinc-500">
            ₹{subtotal.toLocaleString("en-IN")} + 18% GST (₹
            {gst.toLocaleString("en-IN")})
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={converted || qty <= 1}
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            aria-label="Decrease quantity"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-zinc-200 text-zinc-700 hover:border-black disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-800 dark:text-zinc-300 dark:hover:border-white"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="w-5 text-center font-mono text-[11px] font-bold">
            {qty}
          </span>
          <button
            type="button"
            disabled={converted || qty >= 9}
            onClick={() => setQty((q) => Math.min(9, q + 1))}
            aria-label="Increase quantity"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-zinc-200 text-zinc-700 hover:border-black disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-800 dark:text-zinc-300 dark:hover:border-white"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[9px] uppercase text-zinc-500">
            Grand Total
          </p>
          <p className="font-mono text-sm font-bold tabular-nums text-black dark:text-white">
            ₹{total.toLocaleString("en-IN")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConverted((c) => !c)}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-[10px] font-semibold transition-all ${
            converted
              ? "border border-zinc-300 bg-white text-black dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
              : "bg-black text-white hover:opacity-85 dark:bg-white dark:text-black"
          }`}
        >
          {converted ? (
            <>
              <Check className="h-3 w-3 text-emerald-500" />
              Converted · Reset
            </>
          ) : (
            <>
              Convert <ArrowRight className="h-3 w-3" /> Invoice
            </>
          )}
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 04 · Immutable GST Snapshots — Live Brand Edit vs Locked Issued Invoice    */
/* -------------------------------------------------------------------------- */
export function SnapshotDemo() {
  const [rebranded, setRebranded] = useState(false);

  return (
    <div className="mono-grid-bg mt-5 rounded-xl border border-zinc-200/80 bg-[#fafafa] p-3 dark:border-neutral-800 dark:bg-[#070709]">
      {/* Workspace Profile Toggle */}
      <div className="flex items-center justify-between rounded-lg border border-zinc-200/80 bg-white px-3 py-2 dark:border-neutral-800 dark:bg-neutral-950">
        <div>
          <p className="font-mono text-[9px] uppercase text-zinc-500">
            Workspace Brand Profile
          </p>
          <p className="text-[11px] font-semibold text-black dark:text-white">
            {rebranded ? "Beaconix Energy LLP (New)" : "Apex Electrical Works"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRebranded((r) => !r)}
          className="cursor-pointer rounded-md border border-zinc-200 px-2 py-1 font-mono text-[10px] font-medium hover:border-black dark:border-neutral-800 dark:hover:border-white"
        >
          {rebranded ? "Revert" : "Change Brand"}
        </button>
      </div>

      {/* Immutable Issued Snapshot */}
      <div className="mt-2 flex items-center justify-between rounded-lg border border-black/80 bg-white px-3 py-2 dark:border-white/40 dark:bg-neutral-950">
        <div>
          <p className="font-mono text-[9px] uppercase text-zinc-500">
            Issued INV-0042 Snapshot
          </p>
          <p className="text-[11px] font-semibold text-black dark:text-white">
            Apex Electrical Works · GSTIN Locked
          </p>
        </div>
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-black dark:text-white">
          {rebranded ? (
            <Lock className="h-3 w-3 text-emerald-500" />
          ) : (
            <Unlock className="h-3 w-3 text-zinc-400" />
          )}
          {rebranded ? "Unchanged" : "Sealed"}
        </span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 05 · Partial Payments & Audit Receipts — Live Installment Settlement       */
/* -------------------------------------------------------------------------- */
export function PaymentsDemo() {
  const total = 30000;
  const [paid, setPaid] = useState(10000);
  const [reversals, setReversals] = useState(0);

  const balance = Math.max(0, total - paid);
  const pct = Math.round((paid / total) * 100);

  return (
    <div className="mono-grid-bg mt-5 rounded-xl border border-zinc-200/80 bg-[#fafafa] p-3 dark:border-neutral-800 dark:bg-[#070709]">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-mono text-[9px] uppercase text-zinc-500">
            INV-0041 · Balance Due
          </p>
          <p className="font-mono text-sm font-bold tabular-nums text-black dark:text-white">
            ₹{balance.toLocaleString("en-IN")}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[10px] font-medium">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              balance === 0 ? "bg-emerald-500" : "bg-amber-500"
            }`}
          />
          {balance === 0 ? "Paid" : `${pct}% Paid`}
        </span>
      </div>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-neutral-800">
        <motion.div
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="h-full rounded-full bg-black dark:bg-white"
        />
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="font-mono text-[9px] text-zinc-500">
          {reversals > 0 ? `${reversals} audit reversal logged` : "Zero decimal drift"}
        </span>
        <div className="flex items-center gap-1.5">
          {paid > 0 && (
            <button
              type="button"
              onClick={() => {
                setPaid((p) => Math.max(0, p - 10000));
                setReversals((r) => r + 1);
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 font-mono text-[10px] font-medium hover:border-black dark:border-neutral-800 dark:bg-neutral-950 dark:hover:border-white"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              Reverse
            </button>
          )}
          <button
            type="button"
            disabled={balance === 0}
            onClick={() => setPaid((p) => Math.min(total, p + 10000))}
            className="cursor-pointer rounded-md bg-black px-2.5 py-1 font-mono text-[10px] font-semibold text-white hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-black"
          >
            + Pay ₹10k
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 06 · Aging Reports & Multi-Tenant RLS — Interactive Buckets & Tenant Switch*/
/* -------------------------------------------------------------------------- */
const TENANT_BUCKETS = {
  A: [
    { label: "Current", pct: 88, amount: "₹1,42,000" },
    { label: "1–30d", pct: 52, amount: "₹48,500" },
    { label: "31–60d", pct: 26, amount: "₹19,200" },
    { label: "60+d", pct: 12, amount: "₹6,400" },
  ],
  B: [
    { label: "Current", pct: 72, amount: "₹84,600" },
    { label: "1–30d", pct: 38, amount: "₹31,000" },
    { label: "31–60d", pct: 18, amount: "₹11,500" },
    { label: "60+d", pct: 8, amount: "₹0" },
  ],
} as const;

export function AgingRlsDemo() {
  const [tenant, setTenant] = useState<"A" | "B">("A");
  const [selectedIdx, setSelectedIdx] = useState(0);

  const buckets = TENANT_BUCKETS[tenant];
  const active = buckets[selectedIdx] ?? buckets[0];

  return (
    <div className="mono-grid-bg mt-5 rounded-xl border border-zinc-200/80 bg-[#fafafa] p-3 dark:border-neutral-800 dark:bg-[#070709]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          <span className="font-mono text-[10px] font-semibold text-black dark:text-white">
            {active.label}: {active.amount}
          </span>
        </div>
        <div className="inline-flex rounded-md border border-zinc-200 bg-white p-0.5 dark:border-neutral-800 dark:bg-neutral-950">
          {(["A", "B"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTenant(t)}
              className={`cursor-pointer rounded px-2 py-0.5 font-mono text-[9px] font-semibold transition-colors ${
                tenant === t
                  ? "bg-black text-white dark:bg-white dark:text-black"
                  : "text-zinc-500"
              }`}
            >
              Tenant {t}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex h-16 items-end gap-2">
        {buckets.map((b, i) => {
          const isSelected = i === selectedIdx;
          return (
            <button
              key={b.label}
              type="button"
              onClick={() => setSelectedIdx(i)}
              className="flex h-full flex-1 cursor-pointer flex-col items-center justify-end gap-1"
            >
              <div className="flex w-full flex-1 items-end">
                <motion.div
                  animate={{ height: `${b.pct}%` }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className={`w-full rounded-t-md transition-colors ${
                    isSelected
                      ? "bg-black dark:bg-white"
                      : "bg-zinc-300 hover:bg-zinc-500 dark:bg-neutral-800 dark:hover:bg-neutral-600"
                  }`}
                />
              </div>
              <span
                className={`font-mono text-[9px] ${
                  isSelected
                    ? "font-bold text-black dark:text-white"
                    : "text-zinc-500"
                }`}
              >
                {b.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
