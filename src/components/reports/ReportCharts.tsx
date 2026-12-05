"use client";

import { useState } from "react";
import { formatCurrency } from "@/lib/billing/calculations";
import type {
  AgingBucketSummary,
  PaymentMethodBreakdown,
  RevenueSeriesPoint,
} from "@/lib/reports/types";

type RevenueComparisonChartProps = {
  series: RevenueSeriesPoint[];
  currency: string;
};

export function RevenueComparisonChart({
  series,
  currency,
}: RevenueComparisonChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (series.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-zinc-200 text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        No invoiced or collected activity in the selected period.
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...series.map((p) => Math.max(p.invoiced, p.collected))
  );

  const chartHeight = 190;
  const topPad = 14;
  const bottomPad = 28;
  const plotHeight = chartHeight - topPad - bottomPad;
  const groupWidth = Math.max(48, Math.min(76, 680 / series.length));
  const svgWidth = Math.max(480, series.length * groupWidth + 32);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4 text-xs text-zinc-600 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-black dark:bg-white" />
            Invoiced
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            Collected
          </span>
        </div>
        {hoveredIdx !== null && series[hoveredIdx] && (
          <div className="rounded-md bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
            {series[hoveredIdx].period_key} · Invoiced:{" "}
            {formatCurrency(series[hoveredIdx].invoiced, currency)} · Collected:{" "}
            {formatCurrency(series[hoveredIdx].collected, currency)}
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${chartHeight}`}
          className="h-52 w-full min-w-[460px]"
          role="img"
          aria-label="Invoiced vs Collected over time chart"
        >
          {/* Horizontal gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = topPad + plotHeight * (1 - ratio);
            return (
              <line
                key={ratio}
                x1={12}
                y1={y}
                x2={svgWidth - 12}
                y2={y}
                className="stroke-zinc-200 dark:stroke-zinc-800"
                strokeWidth={1}
              />
            );
          })}

          {series.map((pt, idx) => {
            const xCenter = 20 + idx * groupWidth + groupWidth / 2;
            const barW = Math.min(18, groupWidth * 0.3);
            const invH = (pt.invoiced / maxVal) * plotHeight;
            const colH = (pt.collected / maxVal) * plotHeight;
            const baseY = topPad + plotHeight;
            const isHovered = hoveredIdx === idx;

            return (
              <g
                key={pt.period_key}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                {isHovered && (
                  <rect
                    x={xCenter - groupWidth / 2 + 2}
                    y={topPad}
                    width={groupWidth - 4}
                    height={plotHeight}
                    rx={4}
                    className="fill-zinc-100/80 dark:fill-zinc-800/50"
                  />
                )}
                <rect
                  x={xCenter - barW - 2}
                  y={baseY - invH}
                  width={barW}
                  height={Math.max(invH, pt.invoiced > 0 ? 2 : 0)}
                  rx={3}
                  className="fill-black dark:fill-white transition-opacity hover:opacity-90"
                />
                <rect
                  x={xCenter + 2}
                  y={baseY - colH}
                  width={barW}
                  height={Math.max(colH, pt.collected > 0 ? 2 : 0)}
                  rx={3}
                  className="fill-emerald-500 transition-opacity hover:opacity-90"
                />
                <text
                  x={xCenter}
                  y={chartHeight - 8}
                  textAnchor="middle"
                  className="fill-zinc-500 text-[10px] dark:fill-zinc-400"
                >
                  {pt.period_key.length > 7 ? pt.period_key.slice(5) : pt.period_key}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

type AgingBucketsChartProps = {
  buckets: AgingBucketSummary[];
  currency: string;
};

const BUCKET_COLORS: Record<AgingBucketSummary["key"], string> = {
  not_yet_due: "bg-emerald-500",
  days_1_30: "bg-amber-400",
  days_31_60: "bg-orange-500",
  days_61_90: "bg-rose-500",
  days_over_90: "bg-red-700",
};

export function AgingBucketsChart({ buckets, currency }: AgingBucketsChartProps) {
  const totalAmount = buckets.reduce((acc, b) => acc + b.amount, 0);

  if (totalAmount <= 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-zinc-200 text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        No open receivables across any aging bucket.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {buckets.map((bucket) => {
        const pct = totalAmount > 0 ? (bucket.amount / totalAmount) * 100 : 0;
        return (
          <div key={bucket.key} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-700 dark:text-zinc-200">
                {bucket.label}{" "}
                <span className="font-normal text-zinc-500 dark:text-zinc-400">
                  ({bucket.count} {bucket.count === 1 ? "invoice" : "invoices"})
                </span>
              </span>
              <span className="font-semibold text-black dark:text-zinc-100">
                {formatCurrency(bucket.amount, currency)}{" "}
                <span className="font-normal text-zinc-500 dark:text-zinc-400">
                  ({pct.toFixed(1)}%)
                </span>
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className={`h-full rounded-full transition-all ${BUCKET_COLORS[bucket.key]}`}
                style={{ width: `${Math.max(bucket.amount > 0 ? 2 : 0, Math.min(100, pct))}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

type PaymentMethodChartProps = {
  methods: PaymentMethodBreakdown[];
  currency: string;
};

const METHOD_BAR_COLORS = [
  "bg-black dark:bg-white",
  "bg-emerald-500",
  "bg-sky-500",
  "bg-violet-500",
  "bg-amber-500",
  "bg-slate-500",
];

export function PaymentMethodChart({ methods, currency }: PaymentMethodChartProps) {
  const total = methods.reduce((acc, m) => acc + m.total_amount, 0);

  if (methods.length === 0 || total <= 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-zinc-200 text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        No completed payments recorded in the selected period.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {methods.map((item, idx) => {
        const pct = total > 0 ? (item.total_amount / total) * 100 : 0;
        const barColor = METHOD_BAR_COLORS[idx % METHOD_BAR_COLORS.length];
        return (
          <div key={item.payment_method} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-700 dark:text-zinc-200">
                {item.payment_method}{" "}
                <span className="font-normal text-zinc-500 dark:text-zinc-400">
                  ({item.transaction_count}{" "}
                  {item.transaction_count === 1 ? "payment" : "payments"})
                </span>
              </span>
              <span className="font-semibold text-black dark:text-zinc-100">
                {formatCurrency(item.total_amount, currency)}{" "}
                <span className="font-normal text-zinc-500 dark:text-zinc-400">
                  ({pct.toFixed(1)}%)
                </span>
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className={`h-full rounded-full transition-all ${barColor}`}
                style={{ width: `${Math.max(2, Math.min(100, pct))}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
