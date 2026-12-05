"use client";

import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import BillingDocumentForm from "@/components/billing/BillingDocumentForm";

export default function NewQuotationPage() {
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
          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            New Quotation
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            A unique quotation number will be generated atomically when you save.
          </p>
        </div>

        <BillingDocumentForm type="quotation" />
      </main>
    </div>
  );
}
