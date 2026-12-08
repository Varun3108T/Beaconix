"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import AppHeader from "@/components/AppHeader";
import { InteractiveHoverButton } from "@/components/ui/interactive-hover-button";
import RecordPaymentModal, {
  type EligibleInvoiceOption,
} from "@/components/billing/RecordPaymentModal";
import ReversePaymentModal from "@/components/billing/ReversePaymentModal";
import ReceiptPreviewModal from "@/components/billing/ReceiptPreviewModal";
import {
  calculateBalanceAfterPayment,
  calculateInvoicePaymentSummary,
  calculatePaymentMetricsByCurrency,
  formatCurrency,
  validateBillingDateRange,
} from "@/lib/billing/calculations";
import {
  downloadPaymentReceiptPdf,
  type PaymentReceiptPdfInput,
} from "@/lib/billing/pdf";
import {
  PAYMENT_METHODS,
  type InvoiceRecord,
  type PaymentMethod,
  type PaymentStatus,
  type PaymentWithInvoice,
} from "@/lib/billing/types";
import type { PdfLogoImage } from "@/lib/business-profile/types";
import { loadBusinessLogoDataUrl } from "@/lib/business-profile/logo";
import { resolveReceiptIssuer } from "@/lib/business-profile/validation";

const PAGE_SIZE = 10;

export default function PaymentsPage() {
  const [payments, setPayments] = useState<PaymentWithInvoice[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [logoCache, setLogoCache] = useState<Record<string, PdfLogoImage | null>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState<"All" | PaymentMethod>("All");
  const [statusFilter, setStatusFilter] = useState<"All" | PaymentStatus>("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<
    "date_desc" | "date_asc" | "amount_desc" | "amount_asc"
  >("date_desc");
  const [currentPage, setCurrentPage] = useState(1);

  // Modals
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [reversingPayment, setReversingPayment] = useState<{
    id: string;
    payment_number: string;
    amount: number;
    currency: string;
    payment_date: string;
    payment_method: string;
  } | null>(null);
  const [receiptPreviewData, setReceiptPreviewData] =
    useState<PaymentReceiptPdfInput | null>(null);

  const reloadData = () => {
    setIsLoading(true);
    setFetchError(null);
    setReloadTick((t) => t + 1);
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const supabase = createClient();
        const [payRes, invRes] = await Promise.all([
          supabase
            .from("payments")
            .select(
              "*, invoices(id, invoice_number, customer_name, customer_phone, currency, total, status, issuer_snapshot)"
            )
            .order("payment_date", { ascending: false })
            .order("created_at", { ascending: false }),
          supabase
            .from("invoices")
            .select("*")
            .order("issue_date", { ascending: false }),
        ]);

        if (!active) return;

        if (payRes.error) {
          setFetchError("Unable to load payments: " + payRes.error.message);
        } else if (invRes.error) {
          setFetchError("Unable to load invoices: " + invRes.error.message);
        } else {
          const loadedPayments = (payRes.data as unknown as PaymentWithInvoice[]) ?? [];
          setPayments(loadedPayments);
          setInvoices((invRes.data as InvoiceRecord[]) ?? []);

          // Preload unique historical logo paths referenced by issued invoice snapshots
          const uniqueLogoPaths = Array.from(
            new Set(
              loadedPayments
                .map((p) => p.invoices?.issuer_snapshot?.logo_path)
                .filter((path): path is string => Boolean(path && path.trim()))
            )
          );
          if (uniqueLogoPaths.length > 0) {
            const entries = await Promise.all(
              uniqueLogoPaths.map(async (path) => {
                const img = await loadBusinessLogoDataUrl(supabase, path);
                return [path, img] as const;
              })
            );
            if (active) {
              setLogoCache(Object.fromEntries(entries));
            }
          }
        }
      } catch {
        if (active) {
          setFetchError("An unexpected error occurred while loading payment data.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  // Group payments by invoice_id to compute authoritative balances per invoice
  const paymentsByInvoice = useMemo(() => {
    const map: Record<string, PaymentWithInvoice[]> = {};
    for (const p of payments) {
      if (!map[p.invoice_id]) map[p.invoice_id] = [];
      map[p.invoice_id].push(p);
    }
    return map;
  }, [payments]);

  // Dashboard metrics isolated per currency (exact decimal.js sums, never mixing currencies)
  const metricsByCurrency = useMemo(
    () => calculatePaymentMetricsByCurrency(invoices, payments),
    [invoices, payments]
  );
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);
  const activeCurrency =
    selectedCurrency && metricsByCurrency.some((m) => m.currency === selectedCurrency)
      ? selectedCurrency
      : metricsByCurrency[0]?.currency ?? "INR";
  const metrics = metricsByCurrency.find((m) => m.currency === activeCurrency) ?? {
    currency: activeCurrency,
    totalReceived: 0,
    totalOutstanding: 0,
    paidInvoicesCount: 0,
    partiallyPaidInvoicesCount: 0,
    overduePartiallyPaidCount: 0,
  };

  // Eligible issued unpaid invoices for the Record Payment modal
  const eligibleInvoices: EligibleInvoiceOption[] = useMemo(() => {
    const list: EligibleInvoiceOption[] = [];
    for (const inv of invoices) {
      if (inv.status === "Draft" || inv.status === "Cancelled") continue;
      const summary = calculateInvoicePaymentSummary(
        inv.total,
        paymentsByInvoice[inv.id] ?? []
      );
      if (summary.outstandingBalance > 0) {
        list.push({
          id: inv.id,
          invoice_number: inv.invoice_number,
          customer_name: inv.customer_name,
          currency: inv.currency,
          status: inv.status,
          total: summary.invoiceTotal,
          total_paid: summary.totalPaid,
          outstanding_balance: summary.outstandingBalance,
        });
      }
    }
    return list;
  }, [invoices, paymentsByInvoice]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = payments.filter((p) => {
      if (methodFilter !== "All" && p.payment_method !== methodFilter) {
        return false;
      }
      if (statusFilter !== "All" && p.status !== statusFilter) {
        return false;
      }
      if (dateFrom && p.payment_date < dateFrom) return false;
      if (dateTo && p.payment_date > dateTo) return false;

      if (q) {
        const matchesPayNum = p.payment_number.toLowerCase().includes(q);
        const matchesInvNum = (p.invoices?.invoice_number ?? "")
          .toLowerCase()
          .includes(q);
        const matchesCustomer = (p.invoices?.customer_name ?? "")
          .toLowerCase()
          .includes(q);
        if (!matchesPayNum && !matchesInvNum && !matchesCustomer) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      switch (sortBy) {
        case "date_asc":
          return a.payment_date.localeCompare(b.payment_date);
        case "amount_desc":
          return Number(b.amount) - Number(a.amount);
        case "amount_asc":
          return Number(a.amount) - Number(b.amount);
        case "date_desc":
        default:
          return b.payment_date.localeCompare(a.payment_date);
      }
    });
  }, [payments, searchQuery, methodFilter, statusFilter, dateFrom, dateTo, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = filteredAndSorted.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const buildReceiptData = (p: PaymentWithInvoice): PaymentReceiptPdfInput | null => {
    if (p.status !== "Completed" || !p.invoices) return null;
    const invSummary = calculateInvoicePaymentSummary(
      p.invoices.total,
      paymentsByInvoice[p.invoice_id] ?? []
    );
    const receiptIssuer = resolveReceiptIssuer(p.invoices.issuer_snapshot);
    const receiptLogo = receiptIssuer?.logo_path
      ? logoCache[receiptIssuer.logo_path] ?? null
      : null;
    return {
      paymentNumber: p.payment_number,
      paymentDate: p.payment_date,
      status: p.status,
      customerName: p.invoices.customer_name,
      customerPhone: p.invoices.customer_phone,
      invoiceNumber: p.invoices.invoice_number,
      currency: p.invoices.currency,
      paymentAmount: Number(p.amount),
      paymentMethod: p.payment_method,
      referenceNumber: p.reference_number,
      remainingBalance:
        calculateBalanceAfterPayment(
          p.invoices.total,
          paymentsByInvoice[p.invoice_id] ?? [],
          p.id
        ) ?? invSummary.outstandingBalance,
      notes: p.notes,
      issuer: receiptIssuer,
      logoImage: receiptLogo,
    };
  };

  return (
    <div className="min-h-screen bg-[#fafafa] text-black dark:bg-black dark:text-white">
      <AppHeader />

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
              Receivables & Collections
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Payments</h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Record manual invoice payments, track balances, reverse mistakes with audit trails, and generate receipts.
            </p>
          </div>

          <InteractiveHoverButton
            type="button"
            onClick={() => setShowRecordModal(true)}
            text="Record Payment"
            className="px-5 py-2.5 text-sm"
          />
        </div>

        {/* Summary KPI Cards (isolated per currency) */}
        {metricsByCurrency.length > 1 && (
          <div
            role="group"
            aria-label="Select KPI currency"
            className="mb-3 flex flex-wrap items-center gap-2"
          >
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Currency:
            </span>
            {metricsByCurrency.map((m) => (
              <button
                key={m.currency}
                type="button"
                aria-pressed={m.currency === activeCurrency}
                onClick={() => setSelectedCurrency(m.currency)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  m.currency === activeCurrency
                    ? "bg-black dark:bg-white dark:text-black text-white"
                    : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                }`}
              >
                {m.currency}
              </button>
            ))}
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Totals are never combined across currencies.
            </span>
          </div>
        )}
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="saas-card rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Total Received
            </p>
            {isLoading ? (
              <div className="mt-3 h-7 w-28 animate-pulse rounded bg-zinc-200 dark:bg-neutral-900" />
            ) : (
              <p className="mt-2 text-2xl font-bold text-green-600 dark:text-green-400">
                {formatCurrency(metrics.totalReceived, metrics.currency)}
              </p>
            )}
          </div>

          <div className="saas-card rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Total Outstanding
            </p>
            {isLoading ? (
              <div className="mt-3 h-7 w-28 animate-pulse rounded bg-zinc-200 dark:bg-neutral-900" />
            ) : (
              <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
                {formatCurrency(metrics.totalOutstanding, metrics.currency)}
              </p>
            )}
          </div>

          <div className="saas-card rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Fully Paid Invoices
            </p>
            {isLoading ? (
              <div className="mt-3 h-7 w-14 animate-pulse rounded bg-zinc-200 dark:bg-neutral-900" />
            ) : (
              <p className="mt-2 text-2xl font-bold text-black dark:text-white">
                {metrics.paidInvoicesCount}
              </p>
            )}
          </div>

          <div className="saas-card rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Partially Paid Invoices
            </p>
            {isLoading ? (
              <div className="mt-3 h-7 w-14 animate-pulse rounded bg-zinc-200 dark:bg-neutral-900" />
            ) : (
              <>
                <p className="mt-2 text-2xl font-bold text-teal-600 dark:text-teal-400">
                  {metrics.partiallyPaidInvoicesCount}
                </p>
                {metrics.overduePartiallyPaidCount > 0 && (
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Includes {metrics.overduePartiallyPaidCount} past due (Overdue)
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="mb-6 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <input
              type="text"
              placeholder="Search PAY #, INV #, customer..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
            />

            <select
              aria-label="Filter by payment method"
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value as "All" | PaymentMethod);
                setCurrentPage(1);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
            >
              <option value="All">All Methods</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by payment status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "All" | PaymentStatus);
                setCurrentPage(1);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
            >
              <option value="All">All Statuses</option>
              <option value="Completed">Completed</option>
              <option value="Reversed">Reversed</option>
            </select>

            <input
              type="date"
              aria-label="Payment date from"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:[color-scheme:dark]"
            />

            <input
              type="date"
              aria-label="Payment date to"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:[color-scheme:dark]"
            />

            <select
              aria-label="Sort payments"
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as
                    | "date_desc"
                    | "date_asc"
                    | "amount_desc"
                    | "amount_asc"
                )
              }
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
            >
              <option value="date_desc">Newest First</option>
              <option value="date_asc">Oldest First</option>
              <option value="amount_desc">Amount: High to Low</option>
              <option value="amount_asc">Amount: Low to High</option>
            </select>
          </div>

          {(validateBillingDateRange(dateFrom, dateTo) ||
            searchQuery.trim() !== "" ||
            methodFilter !== "All" ||
            statusFilter !== "All" ||
            dateFrom !== "" ||
            dateTo !== "" ||
            sortBy !== "date_desc") && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-[#27272a]">
              {validateBillingDateRange(dateFrom, dateTo) ? (
                <p
                  role="alert"
                  className="text-xs font-medium text-red-600 dark:text-red-400"
                >
                  {validateBillingDateRange(dateFrom, dateTo)}
                </p>
              ) : (
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Showing {filteredAndSorted.length} of {payments.length} payments
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setMethodFilter("All");
                  setStatusFilter("All");
                  setDateFrom("");
                  setDateTo("");
                  setSortBy("date_desc");
                  setCurrentPage(1);
                }}
                className="text-xs font-semibold text-zinc-900 hover:underline dark:text-white"
              >
                Reset Filters
              </button>
            </div>
          )}
        </div>

        {/* Payments Table */}
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
          {isLoading ? (
            <div className="space-y-3 p-6">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Loading payment history...
              </p>
              <div className="h-12 animate-pulse rounded-lg bg-zinc-100 dark:bg-neutral-900" />
              <div className="h-12 animate-pulse rounded-lg bg-zinc-100 dark:bg-neutral-900" />
            </div>
          ) : fetchError ? (
            <div className="p-6">
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
                <p>{fetchError}</p>
                <button
                  type="button"
                  onClick={reloadData}
                  className="mt-2 font-semibold underline"
                >
                  Retry
                </button>
              </div>
            </div>
          ) : payments.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-base font-semibold text-zinc-900 dark:text-slate-200">
                No payments recorded yet
              </p>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Record payments against issued invoices to track balances and generate receipts.
              </p>
              <button
                type="button"
                onClick={() => setShowRecordModal(true)}
                className="mt-4 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700"
              >
                + Record First Payment
              </button>
            </div>
          ) : filteredAndSorted.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              No payments match your current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wider text-zinc-500 dark:border-neutral-800 dark:bg-[#080808] dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">Payment #</th>
                    <th className="px-4 py-3">Invoice / Customer</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Method & Ref</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-[#27272a]">
                  {paginated.map((payment) => {
                    const inv = payment.invoices;
                    const currency = inv?.currency ?? "INR";
                    const receiptData = buildReceiptData(payment);

                    return (
                      <tr
                        key={payment.id}
                        className="hover:bg-zinc-50/80 dark:hover:bg-[#202024]"
                      >
                        <td className="px-4 py-3 font-mono font-semibold text-black dark:text-white">
                          {payment.payment_number}
                        </td>
                        <td className="px-4 py-3">
                          {inv ? (
                            <>
                              <Link
                                href={`/invoices/${inv.id}`}
                                className="font-mono text-xs font-semibold text-zinc-900 hover:underline dark:text-white"
                              >
                                {inv.invoice_number}
                              </Link>
                              <p className="text-xs text-zinc-600 dark:text-slate-300">
                                {inv.customer_name}
                              </p>
                            </>
                          ) : (
                            <span className="text-xs text-zinc-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-zinc-600 dark:text-slate-300">
                          {payment.payment_date}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-zinc-900 dark:text-slate-200">
                            {payment.payment_method}
                          </p>
                          {payment.reference_number && (
                            <p className="font-mono text-xs text-zinc-500">
                              Ref: {payment.reference_number}
                            </p>
                          )}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-semibold ${
                            payment.status === "Reversed"
                              ? "line-through text-zinc-400"
                              : "text-green-700 dark:text-green-400"
                          }`}
                        >
                          {formatCurrency(payment.amount, currency)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-zinc-900 dark:text-zinc-100">
                            <span
                              aria-hidden="true"
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                payment.status === "Completed"
                                  ? "bg-emerald-500"
                                  : "bg-red-500"
                              }`}
                            />
                            {payment.status}
                          </span>
                          {payment.status === "Reversed" && payment.reversal_reason && (
                            <p className="mt-1 max-w-[180px] text-[11px] text-red-600 dark:text-red-400">
                              Reason: {payment.reversal_reason}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {payment.status === "Completed" && receiptData ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setReceiptPreviewData(receiptData)}
                                className="rounded-lg bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-neutral-900 dark:text-slate-200"
                              >
                                Receipt
                              </button>
                              <button
                                type="button"
                                onClick={() => downloadPaymentReceiptPdf(receiptData)}
                                title="Download Receipt PDF"
                                className="rounded-lg bg-zinc-100 px-2 py-1 text-xs font-medium text-black hover:bg-zinc-200 dark:bg-neutral-900 dark:text-zinc-100"
                              >
                                PDF
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setReversingPayment({
                                    id: payment.id,
                                    payment_number: payment.payment_number,
                                    amount: Number(payment.amount),
                                    currency,
                                    payment_date: payment.payment_date,
                                    payment_method: payment.payment_method,
                                  })
                                }
                                className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 dark:bg-red-950 dark:text-red-300"
                              >
                                Reverse
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-zinc-400">Reversed</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {filteredAndSorted.length > PAGE_SIZE && (
            <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs text-zinc-600 dark:border-neutral-800 dark:text-zinc-400">
              <span>
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredAndSorted.length)} of{" "}
                {filteredAndSorted.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-zinc-300 px-2.5 py-1 disabled:opacity-50 dark:border-neutral-700"
                >
                  Previous
                </button>
                <span>
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded border border-zinc-300 px-2.5 py-1 disabled:opacity-50 dark:border-neutral-700"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <RecordPaymentModal
        open={showRecordModal}
        invoices={eligibleInvoices}
        onClose={() => setShowRecordModal(false)}
        onRecorded={() => reloadData()}
      />

      <ReversePaymentModal
        open={Boolean(reversingPayment)}
        payment={reversingPayment}
        onClose={() => setReversingPayment(null)}
        onReversed={() => reloadData()}
      />

      <ReceiptPreviewModal
        open={Boolean(receiptPreviewData)}
        data={receiptPreviewData}
        onClose={() => setReceiptPreviewData(null)}
      />
    </div>
  );
}
