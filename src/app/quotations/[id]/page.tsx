"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AppHeader from "@/components/AppHeader";
import StatusBadge from "@/components/billing/StatusBadge";
import PdfPreviewModal from "@/components/billing/PdfPreviewModal";
import {
  addDaysLocalDateString,
  formatCurrency,
  getEffectiveQuotationStatus,
  getTodayLocalDateString,
} from "@/lib/billing/calculations";
import { downloadBillingPdf, type BillingPdfInput } from "@/lib/billing/pdf";
import type {
  BillingItemRecord,
  ConversionResult,
  QuotationRecord,
  QuotationStatus,
} from "@/lib/billing/types";
import type {
  BusinessProfileRecord,
  PdfLogoImage,
} from "@/lib/business-profile/types";
import { resolveDocumentIssuer } from "@/lib/business-profile/validation";
import { loadBusinessLogoDataUrl } from "@/lib/business-profile/logo";

export default function QuotationDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const quotationId = params.id;

  const [quotation, setQuotation] = useState<QuotationRecord | null>(null);
  const [items, setItems] = useState<BillingItemRecord[]>([]);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfileRecord | null>(null);
  const [logoImage, setLogoImage] = useState<PdfLogoImage | null>(null);
  const [linkedInvoice, setLinkedInvoice] = useState<{
    id: string;
    invoice_number: string;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Convert to Invoice modal state
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [convertIssueDate, setConvertIssueDate] = useState(getTodayLocalDateString());
  const [convertDueDate, setConvertDueDate] = useState(addDaysLocalDateString(30));
  const [isConverting, setIsConverting] = useState(false);

  // PDF Preview state
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  useEffect(() => {
    let active = true;
    const loadQuotation = async () => {
      try {
        const supabase = createClient();

        const [quoteRes, itemsRes, invRes] = await Promise.all([
          supabase.from("quotations").select("*").eq("id", quotationId).single(),
          supabase
            .from("quotation_items")
            .select("*")
            .eq("quotation_id", quotationId)
            .order("created_at", { ascending: true }),
          supabase
            .from("invoices")
            .select("id, invoice_number")
            .eq("quotation_id", quotationId)
            .maybeSingle(),
        ]);

        if (!active) return;

        let loadedQuotation: QuotationRecord | null = null;
        if (quoteRes.error) {
          setErrorMessage("Quotation not found or access denied.");
        } else {
          loadedQuotation = quoteRes.data as QuotationRecord;
          setQuotation(loadedQuotation);
        }

        if (!itemsRes.error && itemsRes.data) {
          setItems(itemsRes.data as BillingItemRecord[]);
        }

        if (!invRes.error && invRes.data) {
          setLinkedInvoice(invRes.data as { id: string; invoice_number: string });
        } else {
          setLinkedInvoice(null);
        }

        // Only Draft quotations preview the live business profile; issued quotations strictly use issuer_snapshot
        if (loadedQuotation?.status === "Draft") {
          try {
            const {
              data: { user },
            } = await supabase.auth.getUser();
            if (active && user) {
              const profileRes = await supabase
                .from("business_profiles")
                .select("*")
                .eq("user_id", user.id)
                .maybeSingle();
              if (active) {
                setBusinessProfile(
                  !profileRes.error && profileRes.data
                    ? (profileRes.data as BusinessProfileRecord)
                    : null
                );
              }
            }
          } catch {
            if (active) setBusinessProfile(null);
          }
        } else {
          setBusinessProfile(null);
        }
      } catch {
        if (active) {
          setErrorMessage("Unexpected error loading quotation.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };
    loadQuotation();
    return () => {
      active = false;
    };
  }, [quotationId]);

  useEffect(() => {
    if (!showConvertModal || isConverting) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowConvertModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showConvertModal, isConverting]);

  const handleStatusChange = async (nextStatus: QuotationStatus) => {
    if (!quotation || isUpdatingStatus) return;
    setActionError(null);
    setIsUpdatingStatus(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("quotations")
        .update({ status: nextStatus })
        .eq("id", quotation.id)
        .select("*")
        .single();

      if (error) {
        setActionError("Failed to update status: " + error.message);
      } else if (data) {
        setQuotation(data as QuotationRecord);
      }
    } catch {
      setActionError("Unexpected error updating quotation status.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleDeleteDraft = async () => {
    if (!quotation || quotation.status !== "Draft" || isDeleting) return;
    const confirmed = window.confirm(
      `Delete draft quotation ${quotation.quote_number}? This cannot be undone.`
    );
    if (!confirmed) return;

    setActionError(null);
    setIsDeleting(true);
    try {
      const supabase = createClient();
      const { error: itemsErr } = await supabase
        .from("quotation_items")
        .delete()
        .eq("quotation_id", quotation.id);

      if (itemsErr) {
        setActionError("Failed to delete quotation items: " + itemsErr.message);
        setIsDeleting(false);
        return;
      }

      const { error } = await supabase
        .from("quotations")
        .delete()
        .eq("id", quotation.id)
        .eq("status", "Draft");

      if (error) {
        setActionError("Failed to delete quotation: " + error.message);
        setIsDeleting(false);
        return;
      }

      router.push("/quotations");
      router.refresh();
    } catch {
      setActionError("Unexpected error deleting quotation.");
      setIsDeleting(false);
    }
  };

  const handleConvert = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!quotation || isConverting) return;

    setActionError(null);
    if (!convertIssueDate) {
      setActionError("Invoice issue date is required.");
      return;
    }
    if (convertDueDate && convertDueDate < convertIssueDate) {
      setActionError("Invoice due date cannot be earlier than issue date.");
      return;
    }

    setIsConverting(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("convert_quotation_to_invoice", {
        p_quotation_id: quotation.id,
        p_issue_date: convertIssueDate,
        p_due_date: convertDueDate || null,
      });

      if (error) {
        setActionError(error.message || "Conversion failed.");
        setIsConverting(false);
        return;
      }

      const result = data as ConversionResult;
      setShowConvertModal(false);
      router.push(`/invoices/${result.invoice_id}`);
      router.refresh();
    } catch {
      setActionError("Unexpected error during quotation conversion.");
      setIsConverting(false);
    }
  };

  const effectiveStatus = quotation
    ? getEffectiveQuotationStatus(quotation.status, quotation.valid_until)
    : "Draft";

  const resolvedIssuer = quotation
    ? resolveDocumentIssuer({
        status: quotation.status,
        issuerSnapshot: quotation.issuer_snapshot,
        liveProfile: businessProfile,
      })
    : null;

  const issuerLogoPath = resolvedIssuer?.logo_path ?? null;

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!issuerLogoPath) {
        if (active) setLogoImage(null);
        return;
      }
      const supabase = createClient();
      const loaded = await loadBusinessLogoDataUrl(supabase, issuerLogoPath);
      if (active) setLogoImage(loaded);
    })();
    return () => {
      active = false;
    };
  }, [issuerLogoPath]);

  const pdfData: BillingPdfInput | null = quotation
    ? {
        type: "quotation",
        documentNumber: quotation.quote_number,
        status: effectiveStatus,
        issueDate: quotation.issue_date,
        secondaryDateLabel: "Valid Until",
        secondaryDate: quotation.valid_until,
        currency: quotation.currency,
        customerName: quotation.customer_name,
        customerPhone: quotation.customer_phone,
        items,
        subtotal: Number(quotation.subtotal),
        discountAmount: Number(quotation.discount_amount),
        taxAmount: Number(quotation.tax_amount),
        total: Number(quotation.total),
        notes: quotation.notes,
        terms: quotation.terms,
        issuer: resolvedIssuer,
        logoImage,
      }
    : null;

  return (
    <div className="min-h-screen bg-[#fafafa] text-black dark:bg-black dark:text-white">
      <AppHeader />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-8">
        <div className="mb-6">
          <Link
            href="/quotations"
            className="text-sm font-medium text-zinc-900 hover:underline dark:text-white"
          >
            ← Back to Quotations
          </Link>
        </div>

        {isLoading ? (
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-8 dark:border-neutral-800 dark:bg-[#0d0d0d]">
            <div className="h-6 w-48 animate-pulse rounded bg-zinc-200 dark:bg-neutral-900" />
            <div className="h-32 animate-pulse rounded bg-zinc-100 dark:bg-neutral-900" />
          </div>
        ) : errorMessage || !quotation ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {errorMessage || "Quotation not found."}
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
            <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="font-mono text-2xl font-bold text-black dark:text-white">
                      {quotation.quote_number}
                    </h1>
                    <StatusBadge status={effectiveStatus} />
                  </div>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    Customer: <strong className="text-zinc-900 dark:text-slate-200">{quotation.customer_name}</strong> ({quotation.customer_phone})
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {pdfData && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowPdfPreview(true)}
                        className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:bg-neutral-800"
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

              {/* Lifecycle Controls */}
              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-4 dark:border-neutral-800">
                {quotation.status === "Draft" && (
                  <>
                    <Link
                      href={`/quotations/${quotation.id}/edit`}
                      className="rounded-lg bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-neutral-900 dark:text-white"
                    >
                      Edit Draft
                    </Link>
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleStatusChange("Sent")}
                      className="rounded-lg bg-black px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200 disabled:opacity-60"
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

                {quotation.status === "Sent" && (
                  <>
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleStatusChange("Accepted")}
                      className="rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-60"
                    >
                      Mark as Accepted
                    </button>
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleStatusChange("Rejected")}
                      className="rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      Mark as Rejected
                    </button>
                  </>
                )}

                {quotation.status === "Accepted" && !linkedInvoice && (
                  <button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      setShowConvertModal(true);
                    }}
                    className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                  >
                    ⚡ Convert to Invoice
                  </button>
                )}

                {linkedInvoice && (
                  <Link
                    href={`/invoices/${linkedInvoice.id}`}
                    className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 text-sm font-semibold text-black hover:bg-zinc-200 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:bg-neutral-800"
                  >
                    <span>Linked Invoice:</span>
                    <span className="font-mono">{linkedInvoice.invoice_number}</span>
                    <span>→</span>
                  </Link>
                )}
              </div>
            </div>

            {/* Metadata Grid */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#0d0d0d]">
                <p className="text-xs font-semibold uppercase text-zinc-500">Issue Date</p>
                <p className="mt-1 font-semibold">{quotation.issue_date}</p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#0d0d0d]">
                <p className="text-xs font-semibold uppercase text-zinc-500">Valid Until</p>
                <p className="mt-1 font-semibold">{quotation.valid_until || "—"}</p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#0d0d0d]">
                <p className="text-xs font-semibold uppercase text-zinc-500">Currency</p>
                <p className="mt-1 font-semibold">{quotation.currency}</p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#0d0d0d]">
                <p className="text-xs font-semibold uppercase text-zinc-500">Grand Total</p>
                <p className="mt-1 text-lg font-bold text-black dark:text-white">
                  {formatCurrency(quotation.total, quotation.currency)}
                </p>
              </div>
            </div>

            {/* Itemized Pricing Table */}
            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
              <div className="border-b border-zinc-200 px-6 py-4 dark:border-neutral-800">
                <h2 className="text-base font-semibold">Itemized Pricing</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500 dark:border-neutral-800 dark:bg-[#080808] dark:text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Unit Price</th>
                      <th className="px-4 py-3 text-right">Discount</th>
                      <th className="px-4 py-3 text-right">Tax</th>
                      <th className="px-4 py-3 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-[#27272a]">
                    {items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-4 py-3 font-medium text-black dark:text-white">
                          {item.description}
                        </td>
                        <td className="px-4 py-3 text-right text-zinc-600 dark:text-slate-300">
                          {Number(item.quantity)}
                          {item.unit ? ` ${item.unit}` : ""}
                        </td>
                        <td className="px-4 py-3 text-right text-zinc-600 dark:text-slate-300">
                          {formatCurrency(item.unit_price, quotation.currency)}
                        </td>
                        <td className="px-4 py-3 text-right text-zinc-600 dark:text-slate-300">
                          {Number(item.discount_percent)}% ({formatCurrency(item.line_discount, quotation.currency)})
                        </td>
                        <td className="px-4 py-3 text-right text-zinc-600 dark:text-slate-300">
                          {Number(item.tax_percent)}% ({formatCurrency(item.line_tax, quotation.currency)})
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-black dark:text-white">
                          {formatCurrency(item.line_total, quotation.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end border-t border-zinc-200 p-6 dark:border-neutral-800">
                <div className="w-full max-w-xs space-y-2 text-sm">
                  <div className="flex justify-between text-zinc-600 dark:text-slate-300">
                    <span>Subtotal</span>
                    <span>{formatCurrency(quotation.subtotal, quotation.currency)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-600 dark:text-slate-300">
                    <span>Discount</span>
                    <span>- {formatCurrency(quotation.discount_amount, quotation.currency)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-600 dark:text-slate-300">
                    <span>Tax</span>
                    <span>+ {formatCurrency(quotation.tax_amount, quotation.currency)}</span>
                  </div>
                  <div className="flex justify-between border-t border-zinc-200 pt-2 text-base font-bold text-black dark:border-neutral-800 dark:text-white">
                    <span>Grand Total</span>
                    <span>{formatCurrency(quotation.total, quotation.currency)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Notes, Terms & Activity Timestamps */}
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0d0d0d]">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
                  Notes
                </h3>
                <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-700 dark:text-slate-300">
                  {quotation.notes || "No notes provided."}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0d0d0d]">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
                  Terms & Conditions
                </h3>
                <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-700 dark:text-slate-300">
                  {quotation.terms || "No terms specified."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-6 text-xs text-zinc-500 dark:text-zinc-400">
              <span>Created: {new Date(quotation.created_at).toLocaleString()}</span>
              <span>Last Updated: {new Date(quotation.updated_at).toLocaleString()}</span>
            </div>
          </div>
        )}
      </main>

      {/* Convert to Invoice Modal */}
      {showConvertModal && quotation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Convert Quotation to Invoice"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-[#0d0d0d]">
            <h3 className="text-lg font-bold text-black dark:text-white">
              Convert {quotation.quote_number} to Invoice
            </h3>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              All customer details, line items, discounts, taxes, and totals will be copied atomically into a new invoice.
            </p>

            <form onSubmit={handleConvert} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-zinc-500">
                  Invoice Issue Date *
                </label>
                <input
                  type="date"
                  value={convertIssueDate}
                  disabled={isConverting}
                  onChange={(e) => setConvertIssueDate(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:[color-scheme:dark]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-zinc-500">
                  Invoice Due Date (Optional)
                </label>
                <input
                  type="date"
                  value={convertDueDate}
                  disabled={isConverting}
                  onChange={(e) => setConvertDueDate(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:[color-scheme:dark]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isConverting}
                  onClick={() => setShowConvertModal(false)}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-neutral-700 dark:text-white dark:hover:bg-neutral-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isConverting}
                  className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                >
                  {isConverting ? "Converting..." : "Confirm Conversion"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PdfPreviewModal
        open={showPdfPreview}
        data={pdfData}
        onClose={() => setShowPdfPreview(false)}
      />
    </div>
  );
}
