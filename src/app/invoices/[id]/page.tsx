"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AppHeader, { useBeaconixTheme } from "@/components/AppHeader";
import StatusBadge from "@/components/billing/StatusBadge";
import PdfPreviewModal from "@/components/billing/PdfPreviewModal";
import {
  formatCurrency,
  getEffectiveInvoiceStatus,
} from "@/lib/billing/calculations";
import { downloadBillingPdf, type BillingPdfInput } from "@/lib/billing/pdf";
import type {
  BillingItemRecord,
  InvoiceRecord,
  InvoiceStatus,
} from "@/lib/billing/types";

export default function InvoiceDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const invoiceId = params.id;
  const { isDarkMode, toggleDarkMode } = useBeaconixTheme();

  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [items, setItems] = useState<BillingItemRecord[]>([]);
  const [sourceQuotation, setSourceQuotation] = useState<{
    id: string;
    quote_number: string;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  useEffect(() => {
    let active = true;
    const loadInvoice = async () => {
      try {
        const supabase = createClient();
        const [invRes, itemsRes] = await Promise.all([
          supabase.from("invoices").select("*").eq("id", invoiceId).single(),
          supabase
            .from("invoice_items")
            .select("*")
            .eq("invoice_id", invoiceId)
            .order("created_at", { ascending: true }),
        ]);

        if (!active) return;

        if (invRes.error || !invRes.data) {
          setErrorMessage("Invoice not found or access denied.");
          setIsLoading(false);
          return;
        }

        const inv = invRes.data as InvoiceRecord;
        setInvoice(inv);
        setItems((itemsRes.data as BillingItemRecord[]) ?? []);

        if (inv.quotation_id) {
          const { data: quoteData } = await supabase
            .from("quotations")
            .select("id, quote_number")
            .eq("id", inv.quotation_id)
            .maybeSingle();

          if (active) {
            setSourceQuotation(
              (quoteData as { id: string; quote_number: string } | null) ?? null
            );
          }
        } else {
          setSourceQuotation(null);
        }
      } catch {
        if (active) {
          setErrorMessage("Unexpected error loading invoice.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };
    loadInvoice();
    return () => {
      active = false;
    };
  }, [invoiceId]);

  const handleStatusChange = async (nextStatus: InvoiceStatus) => {
    if (!invoice || isUpdatingStatus) return;

    if (nextStatus === "Cancelled") {
      const confirmed = window.confirm(
        `Cancel invoice ${invoice.invoice_number}? Cancelled invoices are locked for audit history.`
      );
      if (!confirmed) return;
    }

    setActionError(null);
    setIsUpdatingStatus(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("invoices")
        .update({ status: nextStatus })
        .eq("id", invoice.id)
        .select("*")
        .single();

      if (error) {
        setActionError("Failed to update invoice status: " + error.message);
      } else if (data) {
        setInvoice(data as InvoiceRecord);
      }
    } catch {
      setActionError("Unexpected error updating invoice status.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleDeleteDraft = async () => {
    if (!invoice || invoice.status !== "Draft" || isDeleting) return;
    const confirmed = window.confirm(
      `Delete draft invoice ${invoice.invoice_number}? This cannot be undone.`
    );
    if (!confirmed) return;

    setActionError(null);
    setIsDeleting(true);
    try {
      const supabase = createClient();
      const { error: itemsErr } = await supabase
        .from("invoice_items")
        .delete()
        .eq("invoice_id", invoice.id);

      if (itemsErr) {
        setActionError("Failed to delete invoice items: " + itemsErr.message);
        setIsDeleting(false);
        return;
      }

      const { error } = await supabase
        .from("invoices")
        .delete()
        .eq("id", invoice.id)
        .eq("status", "Draft");

      if (error) {
        setActionError("Failed to delete invoice: " + error.message);
        setIsDeleting(false);
        return;
      }

      router.push("/invoices");
      router.refresh();
    } catch {
      setActionError("Unexpected error deleting invoice.");
      setIsDeleting(false);
    }
  };

  const effectiveStatus = invoice
    ? getEffectiveInvoiceStatus(invoice.status, invoice.due_date)
    : "Draft";

  const pdfData: BillingPdfInput | null = invoice
    ? {
        type: "invoice",
        documentNumber: invoice.invoice_number,
        status: effectiveStatus,
        issueDate: invoice.issue_date,
        secondaryDateLabel: "Due Date",
        secondaryDate: invoice.due_date,
        currency: invoice.currency,
        customerName: invoice.customer_name,
        customerPhone: invoice.customer_phone,
        items,
        subtotal: Number(invoice.subtotal),
        discountAmount: Number(invoice.discount_amount),
        taxAmount: Number(invoice.tax_amount),
        total: Number(invoice.total),
        notes: invoice.notes,
        terms: invoice.terms,
      }
    : null;

  return (
    <div
      className={`min-h-screen ${
        isDarkMode
          ? "dark bg-[#09090b] text-[#f4f4f5]"
          : "bg-slate-50 text-slate-900"
      }`}
    >
      <AppHeader isDarkMode={isDarkMode} onToggleDarkMode={toggleDarkMode} />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-8">
        <div className="mb-6">
          <Link
            href="/invoices"
            className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            ← Back to Invoices
          </Link>
        </div>

        {isLoading ? (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-8 dark:border-[#303036] dark:bg-[#18181b]">
            <div className="h-6 w-48 animate-pulse rounded bg-slate-200 dark:bg-[#27272a]" />
            <div className="h-32 animate-pulse rounded bg-slate-100 dark:bg-[#27272a]" />
          </div>
        ) : errorMessage || !invoice ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {errorMessage || "Invoice not found."}
          </div>
        ) : (
          <div className="space-y-6">
            {actionError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
              >
                {actionError}
              </div>
            )}

            {/* Header & Actions */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#303036] dark:bg-[#18181b]">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="font-mono text-2xl font-bold text-slate-900 dark:text-white">
                      {invoice.invoice_number}
                    </h1>
                    <StatusBadge status={effectiveStatus} />
                  </div>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Customer: <strong className="text-slate-800 dark:text-slate-200">{invoice.customer_name}</strong> ({invoice.customer_phone})
                  </p>
                  {sourceQuotation && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Converted from Quotation:{" "}
                      <Link
                        href={`/quotations/${sourceQuotation.id}`}
                        className="font-mono font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {sourceQuotation.quote_number}
                      </Link>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {pdfData && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowPdfPreview(true)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:hover:bg-[#3f3f46]"
                      >
                        👁️ Preview / Print
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadBillingPdf(pdfData)}
                        className="rounded-lg bg-slate-800 px-3 py-2 text-sm font-medium text-white hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600"
                      >
                        ⬇️ Download PDF
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Lifecycle Controls (Phase 7: Draft, Sent, Overdue derived, Cancelled; no Phase 8 payments) */}
              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4 dark:border-[#303036]">
                {invoice.status === "Draft" && (
                  <>
                    <Link
                      href={`/invoices/${invoice.id}/edit`}
                      className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:bg-[#27272a] dark:text-white"
                    >
                      Edit Draft
                    </Link>
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleStatusChange("Sent")}
                      className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      Mark as Sent
                    </button>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={handleDeleteDraft}
                      className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-60 dark:bg-red-950 dark:text-red-300"
                    >
                      {isDeleting ? "Deleting..." : "Delete Draft"}
                    </button>
                  </>
                )}

                {(invoice.status === "Sent" || invoice.status === "Overdue") && (
                  <>
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleStatusChange("Cancelled")}
                      className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-60 dark:bg-red-950 dark:text-red-300"
                    >
                      Cancel Invoice
                    </button>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Issued invoices are locked to protect financial records.
                    </span>
                  </>
                )}

                {invoice.status === "Cancelled" && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    This invoice has been cancelled and is read-only.
                  </span>
                )}
              </div>
            </div>

            {/* Metadata Grid */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#303036] dark:bg-[#18181b]">
                <p className="text-xs font-semibold uppercase text-slate-500">Issue Date</p>
                <p className="mt-1 font-semibold">{invoice.issue_date}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#303036] dark:bg-[#18181b]">
                <p className="text-xs font-semibold uppercase text-slate-500">Due Date</p>
                <p className="mt-1 font-semibold">{invoice.due_date || "—"}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#303036] dark:bg-[#18181b]">
                <p className="text-xs font-semibold uppercase text-slate-500">Currency</p>
                <p className="mt-1 font-semibold">{invoice.currency}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#303036] dark:bg-[#18181b]">
                <p className="text-xs font-semibold uppercase text-slate-500">Invoice Total</p>
                <p className="mt-1 text-lg font-bold text-blue-700 dark:text-blue-400">
                  {formatCurrency(invoice.total, invoice.currency)}
                </p>
              </div>
            </div>

            {/* Itemized Pricing Table */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-[#303036] dark:bg-[#18181b]">
              <div className="border-b border-slate-200 px-6 py-4 dark:border-[#303036]">
                <h2 className="text-base font-semibold">Itemized Pricing</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-[#303036] dark:bg-[#111113] dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Unit Price</th>
                      <th className="px-4 py-3 text-right">Discount</th>
                      <th className="px-4 py-3 text-right">Tax</th>
                      <th className="px-4 py-3 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#27272a]">
                    {items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                          {item.description}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                          {Number(item.quantity)}
                          {item.unit ? ` ${item.unit}` : ""}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                          {formatCurrency(item.unit_price, invoice.currency)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                          {Number(item.discount_percent)}% ({formatCurrency(item.line_discount, invoice.currency)})
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                          {Number(item.tax_percent)}% ({formatCurrency(item.line_tax, invoice.currency)})
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-white">
                          {formatCurrency(item.line_total, invoice.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end border-t border-slate-200 p-6 dark:border-[#303036]">
                <div className="w-full max-w-xs space-y-2 text-sm">
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Subtotal</span>
                    <span>{formatCurrency(invoice.subtotal, invoice.currency)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Discount</span>
                    <span>- {formatCurrency(invoice.discount_amount, invoice.currency)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Tax</span>
                    <span>+ {formatCurrency(invoice.tax_amount, invoice.currency)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-blue-700 dark:border-[#303036] dark:text-blue-400">
                    <span>Grand Total</span>
                    <span>{formatCurrency(invoice.total, invoice.currency)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Notes, Terms & Timestamps */}
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#303036] dark:bg-[#18181b]">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                  Notes
                </h3>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                  {invoice.notes || "No notes provided."}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#303036] dark:bg-[#18181b]">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                  Terms & Conditions
                </h3>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                  {invoice.terms || "No terms specified."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-6 text-xs text-slate-500 dark:text-slate-400">
              <span>Created: {new Date(invoice.created_at).toLocaleString()}</span>
              <span>Last Updated: {new Date(invoice.updated_at).toLocaleString()}</span>
            </div>
          </div>
        )}
      </main>

      <PdfPreviewModal
        open={showPdfPreview}
        data={pdfData}
        onClose={() => setShowPdfPreview(false)}
      />
    </div>
  );
}
