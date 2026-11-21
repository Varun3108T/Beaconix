"use client";

import type { InvoiceStatus, QuotationStatus } from "@/lib/billing/types";

type StatusBadgeProps = {
  status: QuotationStatus | InvoiceStatus;
};

const STATUS_STYLES: Record<QuotationStatus | InvoiceStatus, string> = {
  Draft:
    "bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300",
  Sent:
    "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  Accepted:
    "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300",
  Rejected:
    "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  Expired:
    "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  Converted:
    "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300",
  Paid:
    "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300",
  "Partially Paid":
    "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
  Overdue:
    "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  Cancelled:
    "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
};

export default function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        STATUS_STYLES[status] ?? STATUS_STYLES.Draft
      }`}
    >
      {status}
    </span>
  );
}
