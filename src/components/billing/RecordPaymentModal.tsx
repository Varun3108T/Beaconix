"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  formatCurrency,
  getTodayLocalDateString,
  validatePaymentInput,
} from "@/lib/billing/calculations";
import {
  PAYMENT_METHODS,
  type InvoiceStatus,
  type PaymentMethod,
  type RecordPaymentResult,
} from "@/lib/billing/types";

export type EligibleInvoiceOption = {
  id: string;
  invoice_number: string;
  customer_name: string;
  currency: string;
  status: InvoiceStatus;
  total: number;
  total_paid: number;
  outstanding_balance: number;
};

type RecordPaymentModalProps = {
  open: boolean;
  invoices: EligibleInvoiceOption[];
  lockedInvoiceId?: string;
  onClose: () => void;
  onRecorded: (result: RecordPaymentResult) => void;
};

export default function RecordPaymentModal({
  open,
  invoices,
  lockedInvoiceId,
  onClose,
  onRecorded,
}: RecordPaymentModalProps) {
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(
    lockedInvoiceId ?? invoices[0]?.id ?? ""
  );
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(getTodayLocalDateString());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Bank Transfer");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [isReviewing, setIsReviewing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const effectiveInvoiceId =
    lockedInvoiceId ??
    (invoices.some((inv) => inv.id === selectedInvoiceId)
      ? selectedInvoiceId
      : invoices[0]?.id ?? "");

  const selectedInvoice = useMemo(
    () => invoices.find((inv) => inv.id === effectiveInvoiceId) ?? null,
    [invoices, effectiveInvoiceId]
  );

  const resetModalState = () => {
    setAmount("");
    setPaymentDate(getTodayLocalDateString());
    setPaymentMethod("Bank Transfer");
    setReferenceNumber("");
    setNotes("");
    setIsReviewing(false);
    setIsSubmitting(false);
    setErrorMessage(null);
  };

  useEffect(() => {
    if (!open || isSubmitting) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        resetModalState();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  const handleClose = () => {
    if (isSubmitting) return;
    resetModalState();
    onClose();
  };

  const handleProceedToReview = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!selectedInvoice) {
      setErrorMessage("Please select an eligible invoice.");
      return;
    }

    const validation = validatePaymentInput({
      invoiceStatus: selectedInvoice.status,
      outstandingBalance: selectedInvoice.outstanding_balance,
      amount,
      paymentDate,
      paymentMethod,
    });

    if (!validation.valid) {
      setErrorMessage(validation.error);
      return;
    }

    setIsReviewing(true);
  };

  const handleConfirmRecord = async () => {
    if (!selectedInvoice || isSubmitting) return;
    setErrorMessage(null);

    const validation = validatePaymentInput({
      invoiceStatus: selectedInvoice.status,
      outstandingBalance: selectedInvoice.outstanding_balance,
      amount,
      paymentDate,
      paymentMethod,
    });

    if (!validation.valid) {
      setErrorMessage(validation.error);
      setIsReviewing(false);
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("record_payment", {
        p_invoice_id: selectedInvoice.id,
        p_amount: validation.normalizedAmount,
        p_payment_date: paymentDate,
        p_payment_method: paymentMethod,
        p_reference_number: referenceNumber.trim() || null,
        p_notes: notes.trim() || null,
      });

      if (error) {
        setErrorMessage(error.message || "Failed to record payment.");
        setIsReviewing(false);
        setIsSubmitting(false);
        return;
      }

      resetModalState();
      onRecorded(data as RecordPaymentResult);
      onClose();
    } catch {
      setErrorMessage("Unexpected error recording payment. Please try again.");
      setIsReviewing(false);
      setIsSubmitting(false);
    }
  };

  const remainingAfter =
    selectedInvoice && Number(amount) > 0
      ? Math.max(0, Number((selectedInvoice.outstanding_balance - Number(amount)).toFixed(2)))
      : selectedInvoice?.outstanding_balance ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Record Payment"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-neutral-800 dark:bg-[#0d0d0d]">
        <div className="mb-4 flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-neutral-800">
          <h3 className="text-lg font-bold text-black dark:text-white">
            {isReviewing ? "Review Payment" : "Record Payment"}
          </h3>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleClose}
            className="text-sm text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-white"
          >
            ✕
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          >
            {errorMessage}
          </div>
        )}

        {invoices.length === 0 ? (
          <div className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            <p className="font-medium text-zinc-900 dark:text-slate-200">
              No eligible issued invoices found.
            </p>
            <p className="mt-1 text-xs">
              Mark a Draft invoice as Sent before recording a payment.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-lg border border-zinc-300 px-4 py-2 text-xs font-medium dark:border-neutral-700"
            >
              Close
            </button>
          </div>
        ) : isReviewing && selectedInvoice ? (
          <div className="space-y-4">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Please verify the payment details before saving. A unique payment number (PAY-XXXXX) will be assigned automatically.
            </p>

            <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-neutral-800 dark:bg-[#080808]">
              <div className="flex justify-between">
                <span className="text-zinc-500">Invoice</span>
                <span className="font-mono font-semibold">{selectedInvoice.invoice_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Customer</span>
                <span className="font-medium">{selectedInvoice.customer_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Payment Date</span>
                <span>{paymentDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Payment Method</span>
                <span>{paymentMethod}</span>
              </div>
              {referenceNumber.trim() && (
                <div className="flex justify-between">
                  <span className="text-zinc-500">Reference #</span>
                  <span className="font-mono text-xs">{referenceNumber.trim()}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-zinc-200 pt-2 text-base font-bold text-green-700 dark:border-neutral-800 dark:text-green-400">
                <span>Payment Amount</span>
                <span>{formatCurrency(amount, selectedInvoice.currency)}</span>
              </div>
              <div className="flex justify-between text-xs text-zinc-500">
                <span>Remaining Balance After</span>
                <span>{formatCurrency(remainingAfter, selectedInvoice.currency)}</span>
              </div>
            </div>

            {notes.trim() && (
              <div className="rounded-lg border border-zinc-200 p-3 text-xs text-zinc-600 dark:border-neutral-800 dark:text-slate-300">
                <span className="font-semibold">Notes:</span> {notes.trim()}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setIsReviewing(false)}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-neutral-700 dark:text-white dark:hover:bg-neutral-900"
              >
                Back to Edit
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleConfirmRecord}
                className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
              >
                {isSubmitting ? "Recording..." : "Confirm & Record Payment"}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleProceedToReview} className="space-y-4">
            {!lockedInvoiceId && (
              <div>
                <label
                  htmlFor="payment-invoice-select"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Select Invoice *
                </label>
                <select
                  id="payment-invoice-select"
                  value={effectiveInvoiceId}
                  onChange={(e) => {
                    setSelectedInvoiceId(e.target.value);
                    setAmount("");
                    setErrorMessage(null);
                  }}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                >
                  {invoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoice_number} — {inv.customer_name} (Bal:{" "}
                      {formatCurrency(inv.outstanding_balance, inv.currency)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedInvoice && (
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-center text-xs dark:border-neutral-800 dark:bg-[#080808]">
                <div>
                  <p className="text-zinc-500">Invoice Total</p>
                  <p className="mt-0.5 font-bold text-black dark:text-white">
                    {formatCurrency(selectedInvoice.total, selectedInvoice.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500">Already Paid</p>
                  <p className="mt-0.5 font-bold text-green-600 dark:text-green-400">
                    {formatCurrency(selectedInvoice.total_paid, selectedInvoice.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500">Balance Due</p>
                  <p className="mt-0.5 font-bold text-zinc-900 dark:text-white">
                    {formatCurrency(
                      selectedInvoice.outstanding_balance,
                      selectedInvoice.currency
                    )}
                  </p>
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor="payment-amount"
                    className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                  >
                    Amount *
                  </label>
                  {selectedInvoice && (
                    <button
                      type="button"
                      onClick={() =>
                        setAmount(selectedInvoice.outstanding_balance.toFixed(2))
                      }
                      className="text-[11px] font-semibold text-zinc-900 hover:underline dark:text-white"
                    >
                      Pay Full Balance
                    </button>
                  )}
                </div>
                <input
                  id="payment-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={selectedInvoice?.outstanding_balance ?? undefined}
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="payment-date"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Payment Date *
                </label>
                <input
                  id="payment-date"
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:[color-scheme:dark]"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="payment-method"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Payment Method *
                </label>
                <select
                  id="payment-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="payment-reference"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Reference # (Optional)
                </label>
                <input
                  id="payment-reference"
                  type="text"
                  placeholder="UTR, cheque #, tx ID..."
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="payment-notes"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                Notes (Optional)
              </label>
              <textarea
                id="payment-notes"
                rows={2}
                placeholder="Optional payment memo..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-neutral-700 dark:text-white dark:hover:bg-neutral-900"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
              >
                Review Payment →
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
