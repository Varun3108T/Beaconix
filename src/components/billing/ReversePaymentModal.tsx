"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/billing/calculations";
import type { RecordPaymentResult } from "@/lib/billing/types";

type ReversePaymentModalProps = {
  open: boolean;
  payment: {
    id: string;
    payment_number: string;
    amount: number;
    currency: string;
    payment_date: string;
    payment_method: string;
  } | null;
  onClose: () => void;
  onReversed: (result: RecordPaymentResult) => void;
};

export default function ReversePaymentModal({
  open,
  payment,
  onClose,
  onReversed,
}: ReversePaymentModalProps) {
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !payment || isSubmitting) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, payment, isSubmitting, onClose]);

  if (!open || !payment) return null;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const trimmed = reason.trim();
    if (!trimmed) {
      setErrorMessage("Please provide a reason for reversing this payment.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("reverse_payment", {
        p_payment_id: payment.id,
        p_reason: trimmed,
      });

      if (error) {
        setErrorMessage(error.message || "Failed to reverse payment.");
        setIsSubmitting(false);
        return;
      }

      setIsSubmitting(false);
      setReason("");
      setErrorMessage(null);
      onReversed(data as RecordPaymentResult);
      onClose();
    } catch {
      setErrorMessage("Unexpected error reversing payment.");
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Reverse Payment ${payment.payment_number}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-[#303036] dark:bg-[#18181b]">
        <h3 className="text-lg font-bold text-red-700 dark:text-red-400">
          Reverse Payment {payment.payment_number}
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Reversing preserves the original payment record for audit history, excludes it from the invoice balance, and recalculates the invoice status automatically.
        </p>

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-[#303036] dark:bg-[#111113]">
          <p>
            <span className="text-slate-500">Amount:</span>{" "}
            <strong className="text-slate-900 dark:text-white">
              {formatCurrency(payment.amount, payment.currency)}
            </strong>
          </p>
          <p className="mt-1">
            <span className="text-slate-500">Date & Method:</span> {payment.payment_date} •{" "}
            {payment.payment_method}
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="reversal-reason"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Reversal Reason *
            </label>
            <textarea
              id="reversal-reason"
              rows={3}
              required
              placeholder="e.g., Duplicate entry, cheque bounced, wrong amount recorded..."
              value={reason}
              disabled={isSubmitting}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-[#52525b] dark:text-white dark:hover:bg-[#27272a]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {isSubmitting ? "Reversing..." : "Confirm Reversal"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
