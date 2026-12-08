"use client";

import type { InvoiceStatus, QuotationStatus } from "@/lib/billing/types";

type StatusBadgeProps = {
  status: QuotationStatus | InvoiceStatus;
};

const STATUS_DOT: Record<QuotationStatus | InvoiceStatus, string> = {
  Draft: "bg-zinc-400 dark:bg-zinc-500",
  Sent: "bg-zinc-900 dark:bg-zinc-100",
  Accepted: "bg-emerald-500",
  Rejected: "bg-red-500",
  Expired: "bg-amber-500",
  Converted: "bg-zinc-900 dark:bg-zinc-100",
  Paid: "bg-emerald-500",
  "Partially Paid": "bg-amber-500",
  Overdue: "bg-red-500",
  Cancelled: "bg-red-500",
};

export default function StatusBadge({ status }: StatusBadgeProps) {
  const isCancelled = status === "Cancelled";
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium tracking-wide ${
        isCancelled
          ? "text-zinc-500 line-through dark:text-zinc-400"
          : "text-zinc-900 dark:text-zinc-100"
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
          STATUS_DOT[status] ?? STATUS_DOT.Draft
        }`}
      />
      {status}
    </span>
  );
}
