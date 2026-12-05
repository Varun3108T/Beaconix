"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AppHeader from "@/components/AppHeader";
import BillingDocumentForm from "@/components/billing/BillingDocumentForm";
import type { BillingItemRecord, InvoiceRecord } from "@/lib/billing/types";

export default function EditInvoicePage() {
  const params = useParams<{ id: string }>();
  const invoiceId = params.id;

  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [items, setItems] = useState<BillingItemRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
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

        if (invRes.error || !invRes.data) {
          setErrorMessage("Invoice not found or access denied.");
        } else {
          setInvoice(invRes.data as InvoiceRecord);
          setItems((itemsRes.data as BillingItemRecord[]) ?? []);
        }
      } catch {
        setErrorMessage("Unexpected error loading invoice.");
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [invoiceId]);

  return (
    <div className="min-h-screen bg-[#fafafa] text-black dark:bg-black dark:text-white">
      <AppHeader />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-8">
        <div className="mb-6">
          <Link
            href={`/invoices/${invoiceId}`}
            className="text-sm font-medium text-zinc-900 hover:underline dark:text-white"
          >
            ← Back to Invoice
          </Link>
        </div>

        {isLoading ? (
          <div className="h-40 animate-pulse rounded-xl bg-zinc-200 dark:bg-[#0d0d0d]" />
        ) : errorMessage || !invoice ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {errorMessage || "Invoice not found."}
          </div>
        ) : invoice.status !== "Draft" ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            <p className="font-semibold">
              Invoice {invoice.invoice_number} cannot be edited.
            </p>
            <p className="mt-1">
              Issued invoices are protected against silent edits to preserve financial history (current status: {invoice.status}).
            </p>
          </div>
        ) : (
          <BillingDocumentForm
            type="invoice"
            documentId={invoice.id}
            initialData={{
              documentNumber: invoice.invoice_number,
              customerId: invoice.customer_id,
              issueDate: invoice.issue_date,
              secondaryDate: invoice.due_date ?? "",
              currency: invoice.currency,
              notes: invoice.notes ?? "",
              terms: invoice.terms ?? "",
              items,
            }}
          />
        )}
      </main>
    </div>
  );
}
