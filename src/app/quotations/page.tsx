"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import AppHeader from "@/components/AppHeader";
import StatusBadge from "@/components/billing/StatusBadge";
import {
  formatCurrency,
  getEffectiveQuotationStatus,
  getTodayLocalDateString,
  validateBillingDateRange,
} from "@/lib/billing/calculations";
import type { QuotationRecord, QuotationStatus } from "@/lib/billing/types";

const PAGE_SIZE = 10;

export default function QuotationsPage() {
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | QuotationStatus>("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<"date_desc" | "date_asc" | "amount_desc" | "amount_asc">(
    "date_desc"
  );
  const [currentPage, setCurrentPage] = useState(1);

  const [reloadTick, setReloadTick] = useState(0);

  const fetchQuotations = () => {
    setIsLoading(true);
    setFetchError(null);
    setReloadTick((t) => t + 1);
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from("quotations")
          .select("*")
          .order("issue_date", { ascending: false })
          .order("created_at", { ascending: false });

        if (!active) return;
        if (error) {
          setFetchError("Unable to load quotations: " + error.message);
        } else if (data) {
          setQuotations(data as QuotationRecord[]);
        }
      } catch {
        if (active) {
          setFetchError("An unexpected error occurred while loading quotations.");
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

  const todayStr = getTodayLocalDateString();

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = quotations.filter((item) => {
      const effectiveStatus = getEffectiveQuotationStatus(
        item.status,
        item.valid_until,
        todayStr
      );

      if (statusFilter !== "All" && effectiveStatus !== statusFilter) {
        return false;
      }

      if (q) {
        const matchesNumber = item.quote_number.toLowerCase().includes(q);
        const matchesCustomer = item.customer_name.toLowerCase().includes(q);
        if (!matchesNumber && !matchesCustomer) return false;
      }

      if (dateFrom && item.issue_date < dateFrom) return false;
      if (dateTo && item.issue_date > dateTo) return false;

      return true;
    });

    return filtered.sort((a, b) => {
      switch (sortBy) {
        case "date_asc":
          return a.issue_date.localeCompare(b.issue_date);
        case "amount_desc":
          return Number(b.total) - Number(a.total);
        case "amount_asc":
          return Number(a.total) - Number(b.total);
        case "date_desc":
        default:
          return b.issue_date.localeCompare(a.issue_date);
      }
    });
  }, [quotations, searchQuery, statusFilter, dateFrom, dateTo, sortBy, todayStr]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = filteredAndSorted.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleDeleteDraft = async (quote: QuotationRecord) => {
    if (quote.status !== "Draft" || deletingId) return;
    const confirmed = window.confirm(
      `Are you sure you want to delete draft quotation ${quote.quote_number}?`
    );
    if (!confirmed) return;

    setDeletingId(quote.id);
    try {
      const supabase = createClient();
      const { error: itemsErr } = await supabase
        .from("quotation_items")
        .delete()
        .eq("quotation_id", quote.id);

      if (itemsErr) {
        alert("Failed to delete quotation items: " + itemsErr.message);
        return;
      }

      const { error } = await supabase
        .from("quotations")
        .delete()
        .eq("id", quote.id)
        .eq("status", "Draft");

      if (error) {
        alert("Failed to delete draft quotation: " + error.message);
      } else {
        setQuotations((prev) => prev.filter((item) => item.id !== quote.id));
      }
    } catch {
      alert("Unexpected error while deleting quotation.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#fafafa] text-black dark:bg-black dark:text-white">
      <AppHeader />

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
              Billing & Estimates
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Quotations</h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Create, send, track, and convert accepted quotations into invoices.
            </p>
          </div>

          <Link
            href="/quotations/new"
            className="rounded-lg bg-black px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
          >
            + New Quotation
          </Link>
        </div>

        {/* Filters Bar */}
        <div className="mb-6 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              placeholder="Search quote # or customer..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
            />

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "All" | QuotationStatus);
                setCurrentPage(1);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
            >
              <option value="All">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Sent">Sent</option>
              <option value="Accepted">Accepted</option>
              <option value="Rejected">Rejected</option>
              <option value="Expired">Expired</option>
              <option value="Converted">Converted</option>
            </select>

            <input
              type="date"
              aria-label="Issue date from"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:[color-scheme:dark]"
            />

            <input
              type="date"
              aria-label="Issue date to"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:[color-scheme:dark]"
            />

            <select
              aria-label="Sort quotations"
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
                  Showing {filteredAndSorted.length} of {quotations.length} quotations
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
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

        {/* List / States */}
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
          {isLoading ? (
            <div className="space-y-3 p-6">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Loading quotations...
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
                  onClick={fetchQuotations}
                  className="mt-2 font-semibold underline"
                >
                  Retry
                </button>
              </div>
            </div>
          ) : quotations.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-base font-semibold text-zinc-900 dark:text-slate-200">
                No quotations yet
              </p>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Create your first quotation to send itemized estimates to customers.
              </p>
              <Link
                href="/quotations/new"
                className="mt-4 inline-block rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
              >
                + Create Quotation
              </Link>
            </div>
          ) : filteredAndSorted.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                No quotations match your current filters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wider text-zinc-500 dark:border-neutral-800 dark:bg-[#080808] dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">Quote #</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Issue Date</th>
                    <th className="px-4 py-3">Valid Until</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-[#27272a]">
                  {paginated.map((quote) => {
                    const effectiveStatus = getEffectiveQuotationStatus(
                      quote.status,
                      quote.valid_until,
                      todayStr
                    );
                    const isDeletingThis = deletingId === quote.id;

                    return (
                      <tr
                        key={quote.id}
                        className="hover:bg-zinc-50/80 dark:hover:bg-[#202024]"
                      >
                        <td className="px-4 py-3 font-mono font-semibold text-black dark:text-white">
                          <Link href={`/quotations/${quote.id}`} className="hover:underline">
                            {quote.quote_number}
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-black dark:text-white">
                            {quote.customer_name}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {quote.customer_phone}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-zinc-600 dark:text-slate-300">
                          {quote.issue_date}
                        </td>
                        <td className="px-4 py-3 text-zinc-600 dark:text-slate-300">
                          {quote.valid_until || "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-black dark:text-white">
                          {formatCurrency(quote.total, quote.currency)}
                          <span className="ml-1 text-[11px] font-normal text-zinc-400">
                            {quote.currency}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={effectiveStatus} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={`/quotations/${quote.id}`}
                              className="rounded-lg bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-neutral-900 dark:text-slate-200 dark:hover:bg-neutral-800"
                            >
                              View
                            </Link>
                            {quote.status === "Draft" && (
                              <>
                                <Link
                                  href={`/quotations/${quote.id}/edit`}
                                  className="rounded-lg bg-zinc-100 px-2.5 py-1 text-xs font-medium text-black hover:bg-zinc-200 dark:bg-neutral-900 dark:text-zinc-100"
                                >
                                  Edit
                                </Link>
                                <button
                                  type="button"
                                  disabled={isDeletingThis}
                                  onClick={() => handleDeleteDraft(quote)}
                                  className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60 dark:bg-red-950 dark:text-red-300"
                                >
                                  {isDeletingThis ? "..." : "Delete"}
                                </button>
                              </>
                            )}
                          </div>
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
    </div>
  );
}
