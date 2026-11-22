"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import StatusBadge from "@/components/billing/StatusBadge";
import { ReportFiltersBar } from "@/components/reports/ReportFiltersBar";
import {
  AgingBucketsChart,
  PaymentMethodChart,
  RevenueComparisonChart,
} from "@/components/reports/ReportCharts";
import {
  formatCurrency,
  getTodayLocalDateString,
} from "@/lib/billing/calculations";
import {
  computePeriodDeltaPercent,
  extractAgingBuckets,
  resolveDatePreset,
  validateDateRange,
} from "@/lib/reports/calculations";
import {
  buildAgingSummaryCsv,
  buildCustomerPerformanceCsv,
  buildPaymentsCsv,
  buildReceivablesCsv,
  buildRevenueSummaryCsv,
  makeReportFilename,
  triggerCsvDownload,
} from "@/lib/reports/csv";
import {
  downloadCustomerPerformancePdf,
  downloadFinancialSummaryPdf,
  downloadPaymentAnalyticsPdf,
  downloadReceivablesAgingPdf,
} from "@/lib/reports/pdf";
import type {
  FinancialReportPayload,
  ReportDatePreset,
} from "@/lib/reports/types";
import { AGING_BUCKET_LABELS } from "@/lib/reports/types";

const PAGE_SIZE = 10;

type SortDir = "asc" | "desc";

function DeltaBadge({
  current,
  previous,
  hasComparison,
}: {
  current: number;
  previous: number;
  hasComparison: boolean;
}) {
  if (!hasComparison) return null;
  const delta = computePeriodDeltaPercent(current, previous);
  if (delta === null) {
    return (
      <span className="mt-1 inline-block text-[11px] text-slate-500 dark:text-zinc-400">
        Prior period: 0
      </span>
    );
  }
  const positive = delta >= 0;
  return (
    <span
      className={`mt-1 inline-block text-[11px] font-medium ${
        positive
          ? "text-emerald-600 dark:text-emerald-400"
          : "text-rose-600 dark:text-rose-400"
      }`}
    >
      {positive ? "+" : ""}
      {delta.toFixed(1)}% vs prior period
    </span>
  );
}

function PaginationControls({
  page,
  totalItems,
  onPageChange,
}: {
  page: number;
  totalItems: number;
  onPageChange: (next: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  if (totalItems <= PAGE_SIZE) return null;
  return (
    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-zinc-800 dark:text-zinc-400">
      <span>
        Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, totalItems)} of{" "}
        {totalItems}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded-md border border-slate-200 px-2.5 py-1 font-medium disabled:opacity-40 dark:border-zinc-700"
        >
          Previous
        </button>
        <span>
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="rounded-md border border-slate-200 px-2.5 py-1 font-medium disabled:opacity-40 dark:border-zinc-700"
        >
          Next
        </button>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const todayStr = useMemo(() => getTodayLocalDateString(), []);
  const initialRange = useMemo(() => resolveDatePreset("this_month", todayStr), [todayStr]);

  const [preset, setPreset] = useState<ReportDatePreset>("this_month");
  const [startDate, setStartDate] = useState<string>(initialRange.startDate ?? "");
  const [endDate, setEndDate] = useState<string>(initialRange.endDate ?? "");
  const [selectedCurrency, setSelectedCurrency] = useState<string>("");

  const [report, setReport] = useState<FinancialReportPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  // Table sorting & pagination states
  const [recSort, setRecSort] = useState<{ field: "days_overdue" | "outstanding_amount" | "due_date"; dir: SortDir }>({
    field: "days_overdue",
    dir: "desc",
  });
  const [recPage, setRecPage] = useState(1);

  const [paySort, setPaySort] = useState<{ field: "payment_date" | "amount"; dir: SortDir }>({
    field: "payment_date",
    dir: "desc",
  });
  const [payPage, setPayPage] = useState(1);

  const [custSort, setCustSort] = useState<{
    field: "total_invoiced" | "total_collected" | "outstanding_balance" | "invoice_count";
    dir: SortDir;
  }>({
    field: "total_invoiced",
    dir: "desc",
  });
  const [custPage, setCustPage] = useState(1);

  const effectiveStart = startDate.trim() === "" ? null : startDate.trim();
  const effectiveEnd = endDate.trim() === "" ? null : endDate.trim();
  const rangeValidation = useMemo(
    () => validateDateRange(effectiveStart, effectiveEnd),
    [effectiveStart, effectiveEnd]
  );

  useEffect(() => {
    if (!rangeValidation.valid) return;

    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (effectiveStart) params.set("startDate", effectiveStart);
        if (effectiveEnd) params.set("endDate", effectiveEnd);
        params.set("today", todayStr);

        const res = await fetch(`/api/reports?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error || `Request failed (${res.status})`);
        }
        const data = (await res.json()) as FinancialReportPayload;
        if (!active) return;
        setReport(data);
        setRecPage(1);
        setPayPage(1);
        setCustPage(1);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load reports.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [effectiveStart, effectiveEnd, todayStr, rangeValidation.valid, reloadTick]);

  const currencies = useMemo(() => report?.currencies ?? [], [report]);
  const activeCurrency = useMemo(() => {
    if (currencies.length === 0) return "INR";
    if (selectedCurrency && currencies.includes(selectedCurrency)) return selectedCurrency;
    return currencies[0];
  }, [currencies, selectedCurrency]);

  const revenueSummary = useMemo(
    () => report?.revenue_by_currency.find((r) => r.currency === activeCurrency) ?? null,
    [report, activeCurrency]
  );

  const revenueSeries = useMemo(
    () => (report?.revenue_series ?? []).filter((s) => s.currency === activeCurrency),
    [report, activeCurrency]
  );

  const receivablesSummary = useMemo(
    () => report?.receivables_by_currency.find((r) => r.currency === activeCurrency) ?? null,
    [report, activeCurrency]
  );

  const agingBuckets = useMemo(
    () => extractAgingBuckets(receivablesSummary),
    [receivablesSummary]
  );

  const receivablesRows = useMemo(() => {
    const filtered = (report?.receivables_rows ?? []).filter(
      (r) => r.currency === activeCurrency
    );
    return [...filtered].sort((a, b) => {
      const mul = recSort.dir === "asc" ? 1 : -1;
      if (recSort.field === "days_overdue") {
        if (a.days_overdue !== b.days_overdue) return (a.days_overdue - b.days_overdue) * mul;
      } else if (recSort.field === "outstanding_amount") {
        if (a.outstanding_amount !== b.outstanding_amount)
          return (a.outstanding_amount - b.outstanding_amount) * mul;
      } else {
        const ad = a.due_date ?? "9999-12-31";
        const bd = b.due_date ?? "9999-12-31";
        if (ad !== bd) return ad.localeCompare(bd) * mul;
      }
      return a.invoice_number.localeCompare(b.invoice_number);
    });
  }, [report, activeCurrency, recSort]);

  const paymentSummary = useMemo(
    () => report?.payment_summary_by_currency.find((p) => p.currency === activeCurrency) ?? null,
    [report, activeCurrency]
  );

  const paymentMethods = useMemo(
    () => (report?.payment_methods ?? []).filter((m) => m.currency === activeCurrency),
    [report, activeCurrency]
  );

  const paymentRows = useMemo(() => {
    const filtered = (report?.payment_rows ?? []).filter((p) => p.currency === activeCurrency);
    return [...filtered].sort((a, b) => {
      const mul = paySort.dir === "asc" ? 1 : -1;
      if (paySort.field === "amount") {
        if (a.amount !== b.amount) return (a.amount - b.amount) * mul;
      } else {
        if (a.payment_date !== b.payment_date) return a.payment_date.localeCompare(b.payment_date) * mul;
      }
      return a.payment_number.localeCompare(b.payment_number);
    });
  }, [report, activeCurrency, paySort]);

  const customerRows = useMemo(() => {
    const filtered = (report?.customer_performance ?? []).filter(
      (c) => c.currency === activeCurrency
    );
    return [...filtered].sort((a, b) => {
      const mul = custSort.dir === "asc" ? 1 : -1;
      const diff = a[custSort.field] - b[custSort.field];
      if (diff !== 0) return diff * mul;
      return a.customer_name.localeCompare(b.customer_name);
    });
  }, [report, activeCurrency, custSort]);

  const topCustomerByInvoiced = useMemo(() => {
    const withInvoices = customerRows.filter((c) => c.total_invoiced > 0);
    if (withInvoices.length === 0) return null;
    return [...withInvoices].sort((a, b) => b.total_invoiced - a.total_invoiced)[0];
  }, [customerRows]);

  const topCustomerByCollected = useMemo(() => {
    const withCollected = customerRows.filter((c) => c.total_collected > 0);
    if (withCollected.length === 0) return null;
    return [...withCollected].sort((a, b) => b.total_collected - a.total_collected)[0];
  }, [customerRows]);

  const hasComparison = Boolean(report?.meta.prev_start_date && report?.meta.prev_end_date);

  function handlePresetChange(nextPreset: ReportDatePreset) {
    setPreset(nextPreset);
    if (nextPreset === "custom") return;
    const resolved = resolveDatePreset(nextPreset, todayStr);
    setStartDate(resolved.startDate ?? "");
    setEndDate(resolved.endDate ?? "");
  }

  function handleResetFilters() {
    const resolved = resolveDatePreset("this_month", todayStr);
    setPreset("this_month");
    setStartDate(resolved.startDate ?? "");
    setEndDate(resolved.endDate ?? "");
    if (currencies.length > 0) setSelectedCurrency(currencies[0]);
  }

  const pagedReceivables = receivablesRows.slice(
    (recPage - 1) * PAGE_SIZE,
    recPage * PAGE_SIZE
  );
  const pagedPayments = paymentRows.slice(
    (payPage - 1) * PAGE_SIZE,
    payPage * PAGE_SIZE
  );
  const pagedCustomers = customerRows.slice(
    (custPage - 1) * PAGE_SIZE,
    custPage * PAGE_SIZE
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#09090b] dark:text-[#f4f4f5]">
      <AppHeader />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Reports &amp; Financial Analytics
            </h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400">
              Track operational billing performance, receivables aging, payment collections, and customer revenue.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading || !report}
              onClick={() =>
                downloadFinancialSummaryPdf({
                  summary: revenueSummary,
                  series: revenueSeries,
                  currency: activeCurrency,
                  startDate: effectiveStart,
                  endDate: effectiveEnd,
                  todayStr,
                })
              }
              className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-50"
            >
              Export Financial Summary PDF
            </button>
          </div>
        </div>

        <ReportFiltersBar
          preset={preset}
          startDate={startDate}
          endDate={endDate}
          dateError={rangeValidation.valid ? null : rangeValidation.error}
          currencies={currencies}
          selectedCurrency={activeCurrency}
          onPresetChange={handlePresetChange}
          onStartDateChange={(val) => {
            setPreset("custom");
            setStartDate(val);
          }}
          onEndDateChange={(val) => {
            setPreset("custom");
            setEndDate(val);
          }}
          onCurrencyChange={setSelectedCurrency}
          onReset={handleResetFilters}
        />

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
            >
              Retry
            </button>
          </div>
        )}

        {loading && !report ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#111113]"
              />
            ))}
          </div>
        ) : (
          <>
            {/* ============================================================
                SECTION 1: REVENUE ANALYTICS
               ============================================================ */}
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-[#111113]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Revenue Analytics ({activeCurrency})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Operational billing totals from issued invoices (Draft &amp; Cancelled excluded) and completed payments.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      triggerCsvDownload(
                        makeReportFilename("revenue-summary", activeCurrency, effectiveStart, effectiveEnd, "csv"),
                        buildRevenueSummaryCsv({
                          summary: revenueSummary,
                          series: revenueSeries,
                          currency: activeCurrency,
                        })
                      )
                    }
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFinancialSummaryPdf({
                        summary: revenueSummary,
                        series: revenueSeries,
                        currency: activeCurrency,
                        startDate: effectiveStart,
                        endDate: effectiveEnd,
                        todayStr,
                      })
                    }
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Export PDF
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">Total Invoiced</div>
                  <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {formatCurrency(revenueSummary?.total_invoiced ?? 0, activeCurrency)}
                  </div>
                  <DeltaBadge
                    current={revenueSummary?.total_invoiced ?? 0}
                    previous={revenueSummary?.prev_invoiced ?? 0}
                    hasComparison={hasComparison}
                  />
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">Total Collected</div>
                  <div className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(revenueSummary?.total_collected ?? 0, activeCurrency)}
                  </div>
                  <DeltaBadge
                    current={revenueSummary?.total_collected ?? 0}
                    previous={revenueSummary?.prev_collected ?? 0}
                    hasComparison={hasComparison}
                  />
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">Outstanding Balance</div>
                  <div className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400">
                    {formatCurrency(revenueSummary?.outstanding_balance ?? 0, activeCurrency)}
                  </div>
                  <span className="mt-1 inline-block text-[11px] text-slate-500 dark:text-zinc-400">
                    Open as of {todayStr}
                  </span>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">Overdue Balance</div>
                  <div className="mt-1 text-xl font-bold text-rose-600 dark:text-rose-400">
                    {formatCurrency(revenueSummary?.overdue_balance ?? 0, activeCurrency)}
                  </div>
                  <span className="mt-1 inline-block text-[11px] text-slate-500 dark:text-zinc-400">
                    Past due date
                  </span>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">Invoices Issued</div>
                  <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {revenueSummary?.invoice_count ?? 0}
                  </div>
                  <span className="mt-1 inline-block text-[11px] text-slate-500 dark:text-zinc-400">
                    In selected period
                  </span>
                </div>
              </div>

              <div className="pt-2">
                <RevenueComparisonChart series={revenueSeries} currency={activeCurrency} />
              </div>
            </section>

            {/* ============================================================
                SECTION 2: RECEIVABLES & OVERDUE AGING
               ============================================================ */}
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-[#111113]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Receivables &amp; Overdue Aging ({activeCurrency})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Current open balances across 5 mutually exclusive aging buckets (excludes Draft, Cancelled, and fully paid invoices).
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      triggerCsvDownload(
                        makeReportFilename("receivables", activeCurrency, effectiveStart, effectiveEnd, "csv"),
                        buildReceivablesCsv(receivablesRows)
                      )
                    }
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Export Receivables CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerCsvDownload(
                        makeReportFilename("invoice-aging", activeCurrency, effectiveStart, effectiveEnd, "csv"),
                        buildAgingSummaryCsv(agingBuckets, activeCurrency)
                      )
                    }
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Export Aging CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadReceivablesAgingPdf({
                        summary: receivablesSummary,
                        buckets: agingBuckets,
                        rows: receivablesRows,
                        currency: activeCurrency,
                        startDate: effectiveStart,
                        endDate: effectiveEnd,
                        todayStr,
                      })
                    }
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Export PDF
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-lg border border-slate-200 p-3 dark:border-zinc-800">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Total Outstanding</div>
                  <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                    {formatCurrency(receivablesSummary?.total_outstanding ?? 0, activeCurrency)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3 dark:border-zinc-800">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Total Overdue</div>
                  <div className="mt-1 text-base font-bold text-rose-600 dark:text-rose-400">
                    {formatCurrency(receivablesSummary?.total_overdue ?? 0, activeCurrency)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3 dark:border-zinc-800">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Current (Not Due)</div>
                  <div className="mt-1 text-base font-bold text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(receivablesSummary?.current_receivables ?? 0, activeCurrency)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3 dark:border-zinc-800">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Overdue Invoices</div>
                  <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                    {receivablesSummary?.overdue_count ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3 dark:border-zinc-800">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Partially Paid</div>
                  <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                    {receivablesSummary?.partially_paid_count ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3 dark:border-zinc-800">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Unpaid Invoices</div>
                  <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                    {receivablesSummary?.unpaid_count ?? 0}
                  </div>
                </div>
              </div>

              <AgingBucketsChart buckets={agingBuckets} currency={activeCurrency} />

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-zinc-800">
                  <thead>
                    <tr className="text-left text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      <th className="py-2.5 pr-4">Invoice</th>
                      <th className="py-2.5 pr-4">Customer</th>
                      <th className="py-2.5 pr-4">
                        <button
                          type="button"
                          onClick={() =>
                            setRecSort((s) => ({
                              field: "due_date",
                              dir: s.field === "due_date" && s.dir === "asc" ? "desc" : "asc",
                            }))
                          }
                          className="hover:text-slate-900 dark:hover:text-white"
                        >
                          Due Date {recSort.field === "due_date" ? (recSort.dir === "asc" ? "↑" : "↓") : ""}
                        </button>
                      </th>
                      <th className="py-2.5 pr-4 text-right">Total</th>
                      <th className="py-2.5 pr-4 text-right">Paid</th>
                      <th className="py-2.5 pr-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setRecSort((s) => ({
                              field: "outstanding_amount",
                              dir: s.field === "outstanding_amount" && s.dir === "desc" ? "asc" : "desc",
                            }))
                          }
                          className="hover:text-slate-900 dark:hover:text-white"
                        >
                          Outstanding{" "}
                          {recSort.field === "outstanding_amount" ? (recSort.dir === "asc" ? "↑" : "↓") : ""}
                        </button>
                      </th>
                      <th className="py-2.5 pr-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setRecSort((s) => ({
                              field: "days_overdue",
                              dir: s.field === "days_overdue" && s.dir === "desc" ? "asc" : "desc",
                            }))
                          }
                          className="hover:text-slate-900 dark:hover:text-white"
                        >
                          Days Overdue{" "}
                          {recSort.field === "days_overdue" ? (recSort.dir === "asc" ? "↑" : "↓") : ""}
                        </button>
                      </th>
                      <th className="py-2.5 pr-4">Aging Bucket</th>
                      <th className="py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                    {pagedReceivables.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-6 text-center text-sm text-slate-500 dark:text-zinc-400">
                          No open receivables for {activeCurrency}.
                        </td>
                      </tr>
                    ) : (
                      pagedReceivables.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/40">
                          <td className="py-2.5 pr-4 font-medium">
                            <Link
                              href={`/invoices/${row.id}`}
                              className="text-indigo-600 hover:underline dark:text-indigo-400"
                            >
                              {row.invoice_number}
                            </Link>
                          </td>
                          <td className="py-2.5 pr-4 text-slate-700 dark:text-zinc-200">{row.customer_name}</td>
                          <td className="py-2.5 pr-4 text-slate-600 dark:text-zinc-400">{row.due_date ?? "—"}</td>
                          <td className="py-2.5 pr-4 text-right text-slate-700 dark:text-zinc-300">
                            {formatCurrency(row.total, row.currency)}
                          </td>
                          <td className="py-2.5 pr-4 text-right text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(row.amount_paid, row.currency)}
                          </td>
                          <td className="py-2.5 pr-4 text-right font-semibold text-slate-900 dark:text-white">
                            {formatCurrency(row.outstanding_amount, row.currency)}
                          </td>
                          <td className="py-2.5 pr-4 text-right text-slate-700 dark:text-zinc-300">
                            {row.days_overdue}
                          </td>
                          <td className="py-2.5 pr-4 text-xs text-slate-600 dark:text-zinc-400">
                            {AGING_BUCKET_LABELS[row.aging_bucket]}
                          </td>
                          <td className="py-2.5">
                            <StatusBadge status={row.status} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <PaginationControls
                page={recPage}
                totalItems={receivablesRows.length}
                onPageChange={setRecPage}
              />
            </section>

            {/* ============================================================
                SECTION 3: PAYMENT ANALYTICS
               ============================================================ */}
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-[#111113]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Payment Analytics ({activeCurrency})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Completed payment collections by method. Reversed payments are excluded from collections and tracked separately for audit visibility.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      triggerCsvDownload(
                        makeReportFilename("payment-history", activeCurrency, effectiveStart, effectiveEnd, "csv"),
                        buildPaymentsCsv(paymentRows)
                      )
                    }
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadPaymentAnalyticsPdf({
                        summary: paymentSummary,
                        methods: paymentMethods,
                        rows: paymentRows,
                        currency: activeCurrency,
                        startDate: effectiveStart,
                        endDate: effectiveEnd,
                        todayStr,
                      })
                    }
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Export PDF
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-200 p-3.5 dark:border-zinc-800">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Total Collected</div>
                  <div className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(paymentSummary?.total_collected ?? 0, activeCurrency)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5 dark:border-zinc-800">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Completed Transactions</div>
                  <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {paymentSummary?.transaction_count ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5 dark:border-zinc-800">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Average Payment</div>
                  <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {formatCurrency(paymentSummary?.average_payment ?? 0, activeCurrency)}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3.5 dark:border-amber-900/40 dark:bg-amber-950/20">
                  <div className="text-xs font-medium text-amber-800 dark:text-amber-300">
                    Reversed Payments (Audit)
                  </div>
                  <div className="mt-1 text-xl font-bold text-amber-700 dark:text-amber-400">
                    {formatCurrency(paymentSummary?.reversed_amount ?? 0, activeCurrency)}
                  </div>
                  <div className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
                    {paymentSummary?.reversed_count ?? 0} reversed · excluded from revenue
                  </div>
                </div>
              </div>

              <PaymentMethodChart methods={paymentMethods} currency={activeCurrency} />

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-zinc-800">
                  <thead>
                    <tr className="text-left text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      <th className="py-2.5 pr-4">Payment #</th>
                      <th className="py-2.5 pr-4">
                        <button
                          type="button"
                          onClick={() =>
                            setPaySort((s) => ({
                              field: "payment_date",
                              dir: s.field === "payment_date" && s.dir === "desc" ? "asc" : "desc",
                            }))
                          }
                          className="hover:text-slate-900 dark:hover:text-white"
                        >
                          Date {paySort.field === "payment_date" ? (paySort.dir === "asc" ? "↑" : "↓") : ""}
                        </button>
                      </th>
                      <th className="py-2.5 pr-4">Invoice</th>
                      <th className="py-2.5 pr-4">Customer</th>
                      <th className="py-2.5 pr-4">Method</th>
                      <th className="py-2.5 pr-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setPaySort((s) => ({
                              field: "amount",
                              dir: s.field === "amount" && s.dir === "desc" ? "asc" : "desc",
                            }))
                          }
                          className="hover:text-slate-900 dark:hover:text-white"
                        >
                          Amount {paySort.field === "amount" ? (paySort.dir === "asc" ? "↑" : "↓") : ""}
                        </button>
                      </th>
                      <th className="py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                    {pagedPayments.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-sm text-slate-500 dark:text-zinc-400">
                          No payments recorded in the selected period.
                        </td>
                      </tr>
                    ) : (
                      pagedPayments.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/40">
                          <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white">
                            {p.payment_number}
                          </td>
                          <td className="py-2.5 pr-4 text-slate-600 dark:text-zinc-400">{p.payment_date}</td>
                          <td className="py-2.5 pr-4">
                            <Link
                              href={`/invoices/${p.invoice_id}`}
                              className="text-indigo-600 hover:underline dark:text-indigo-400"
                            >
                              {p.invoice_number}
                            </Link>
                          </td>
                          <td className="py-2.5 pr-4 text-slate-700 dark:text-zinc-200">{p.customer_name}</td>
                          <td className="py-2.5 pr-4 text-slate-600 dark:text-zinc-400">{p.payment_method}</td>
                          <td className="py-2.5 pr-4 text-right font-semibold text-slate-900 dark:text-white">
                            {formatCurrency(p.amount, p.currency)}
                          </td>
                          <td className="py-2.5">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                p.status === "Completed"
                                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20"
                                  : "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/20"
                              }`}
                            >
                              {p.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <PaginationControls
                page={payPage}
                totalItems={paymentRows.length}
                onPageChange={setPayPage}
              />
            </section>

            {/* ============================================================
                SECTION 4: CUSTOMER PERFORMANCE ANALYTICS
               ============================================================ */}
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-[#111113]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Customer Performance ({activeCurrency})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Billing volume, collections, and open balances grouped by customer.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      triggerCsvDownload(
                        makeReportFilename("customer-performance", activeCurrency, effectiveStart, effectiveEnd, "csv"),
                        buildCustomerPerformanceCsv(customerRows)
                      )
                    }
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCustomerPerformancePdf({
                        rows: customerRows,
                        currency: activeCurrency,
                        startDate: effectiveStart,
                        endDate: effectiveEnd,
                        todayStr,
                      })
                    }
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Export PDF
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 p-3.5 dark:border-zinc-800">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Customers with Invoices</div>
                  <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {report?.meta.customers_with_invoices ?? 0}
                    <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-zinc-400">
                      of {report?.meta.total_customers ?? 0} total
                    </span>
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5 dark:border-zinc-800">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Top Customer (Invoiced)</div>
                  <div className="mt-1 truncate text-base font-bold text-slate-900 dark:text-white">
                    {topCustomerByInvoiced ? topCustomerByInvoiced.customer_name : "—"}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    {topCustomerByInvoiced
                      ? formatCurrency(topCustomerByInvoiced.total_invoiced, activeCurrency)
                      : "No invoices in period"}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5 dark:border-zinc-800">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Top Customer (Collected)</div>
                  <div className="mt-1 truncate text-base font-bold text-emerald-600 dark:text-emerald-400">
                    {topCustomerByCollected ? topCustomerByCollected.customer_name : "—"}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    {topCustomerByCollected
                      ? formatCurrency(topCustomerByCollected.total_collected, activeCurrency)
                      : "No collections in period"}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-zinc-800">
                  <thead>
                    <tr className="text-left text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      <th className="py-2.5 pr-4">Customer</th>
                      <th className="py-2.5 pr-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setCustSort((s) => ({
                              field: "invoice_count",
                              dir: s.field === "invoice_count" && s.dir === "desc" ? "asc" : "desc",
                            }))
                          }
                          className="hover:text-slate-900 dark:hover:text-white"
                        >
                          Invoices {custSort.field === "invoice_count" ? (custSort.dir === "asc" ? "↑" : "↓") : ""}
                        </button>
                      </th>
                      <th className="py-2.5 pr-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setCustSort((s) => ({
                              field: "total_invoiced",
                              dir: s.field === "total_invoiced" && s.dir === "desc" ? "asc" : "desc",
                            }))
                          }
                          className="hover:text-slate-900 dark:hover:text-white"
                        >
                          Total Invoiced{" "}
                          {custSort.field === "total_invoiced" ? (custSort.dir === "asc" ? "↑" : "↓") : ""}
                        </button>
                      </th>
                      <th className="py-2.5 pr-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setCustSort((s) => ({
                              field: "total_collected",
                              dir: s.field === "total_collected" && s.dir === "desc" ? "asc" : "desc",
                            }))
                          }
                          className="hover:text-slate-900 dark:hover:text-white"
                        >
                          Total Collected{" "}
                          {custSort.field === "total_collected" ? (custSort.dir === "asc" ? "↑" : "↓") : ""}
                        </button>
                      </th>
                      <th className="py-2.5 pr-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setCustSort((s) => ({
                              field: "outstanding_balance",
                              dir: s.field === "outstanding_balance" && s.dir === "desc" ? "asc" : "desc",
                            }))
                          }
                          className="hover:text-slate-900 dark:hover:text-white"
                        >
                          Outstanding{" "}
                          {custSort.field === "outstanding_balance" ? (custSort.dir === "asc" ? "↑" : "↓") : ""}
                        </button>
                      </th>
                      <th className="py-2.5 text-right">Avg Invoice</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                    {pagedCustomers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-sm text-slate-500 dark:text-zinc-400">
                          No customer billing activity for {activeCurrency} in the selected period.
                        </td>
                      </tr>
                    ) : (
                      pagedCustomers.map((c) => (
                        <tr
                          key={`${c.customer_id}-${c.currency}`}
                          className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/40"
                        >
                          <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white">
                            {c.customer_name}
                          </td>
                          <td className="py-2.5 pr-4 text-right text-slate-700 dark:text-zinc-300">
                            {c.invoice_count}
                          </td>
                          <td className="py-2.5 pr-4 text-right font-medium text-slate-900 dark:text-white">
                            {formatCurrency(c.total_invoiced, c.currency)}
                          </td>
                          <td className="py-2.5 pr-4 text-right text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(c.total_collected, c.currency)}
                          </td>
                          <td className="py-2.5 pr-4 text-right text-amber-600 dark:text-amber-400">
                            {formatCurrency(c.outstanding_balance, c.currency)}
                          </td>
                          <td className="py-2.5 text-right text-slate-600 dark:text-zinc-400">
                            {formatCurrency(c.average_invoice_value, c.currency)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <PaginationControls
                page={custPage}
                totalItems={customerRows.length}
                onPageChange={setCustPage}
              />
            </section>
          </>
        )}
      </main>
    </div>
  );
}
