"use client";

import type { InvoiceStatus, QuotationStatus } from "@/lib/billing/types";

type StatusBadgeProps = {
  status: QuotationStatus | InvoiceStatus;
};

const STATUS_STYLES: Record<QuotationStatus | InvoiceStatus, string> = {
  Draft:
    "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-zinc-300",
  Sent:
    "border-zinc-300 bg-white text-zinc-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-zinc-100",
  Accepted:
    "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400",
  Rejected:
    "border-red-500/25 bg-red-500/10 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400",
  Expired:
    "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400",
  Converted:
    "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-black",
  Paid:
    "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400",
  "Partially Paid":
    "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400",
  Overdue:
    "border-red-500/25 bg-red-500/10 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400",
  Cancelled:
    "border-zinc-200 bg-zinc-100/70 text-zinc-500 line-through dark:border-neutral-800 dark:bg-neutral-900/70 dark:text-zinc-500",
};

export default function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide ${
        STATUS_STYLES[status] ?? STATUS_STYLES.Draft
      }`}
    >
      {status}
    </span>
  );
}
