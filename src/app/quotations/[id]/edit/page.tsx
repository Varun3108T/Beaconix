"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AppHeader, { useBeaconixTheme } from "@/components/AppHeader";
import BillingDocumentForm from "@/components/billing/BillingDocumentForm";
import type { BillingItemRecord, QuotationRecord } from "@/lib/billing/types";

export default function EditQuotationPage() {
  const params = useParams<{ id: string }>();
  const quotationId = params.id;
  const { isDarkMode, toggleDarkMode } = useBeaconixTheme();

  const [quotation, setQuotation] = useState<QuotationRecord | null>(null);
  const [items, setItems] = useState<BillingItemRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      try {
        const supabase = createClient();
        const [quoteRes, itemsRes] = await Promise.all([
          supabase.from("quotations").select("*").eq("id", quotationId).single(),
          supabase
            .from("quotation_items")
            .select("*")
            .eq("quotation_id", quotationId)
            .order("created_at", { ascending: true }),
        ]);

        if (quoteRes.error || !quoteRes.data) {
          setErrorMessage("Quotation not found or access denied.");
        } else {
          setQuotation(quoteRes.data as QuotationRecord);
          setItems((itemsRes.data as BillingItemRecord[]) ?? []);
        }
      } catch {
        setErrorMessage("Unexpected error loading quotation.");
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [quotationId]);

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
            href={`/quotations/${quotationId}`}
            className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            ← Back to Quotation
          </Link>
        </div>

        {isLoading ? (
          <div className="h-40 animate-pulse rounded-xl bg-slate-200 dark:bg-[#18181b]" />
        ) : errorMessage || !quotation ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {errorMessage || "Quotation not found."}
          </div>
        ) : quotation.status !== "Draft" ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            <p className="font-semibold">
              Quotation {quotation.quote_number} cannot be edited.
            </p>
            <p className="mt-1">
              Only Draft quotations can be edited to protect historical financial records (current status: {quotation.status}).
            </p>
          </div>
        ) : (
          <BillingDocumentForm
            type="quotation"
            documentId={quotation.id}
            initialData={{
              documentNumber: quotation.quote_number,
              customerId: quotation.customer_id,
              issueDate: quotation.issue_date,
              secondaryDate: quotation.valid_until ?? "",
              currency: quotation.currency,
              notes: quotation.notes ?? "",
              terms: quotation.terms ?? "",
              items,
            }}
          />
        )}
      </main>
    </div>
  );
}
