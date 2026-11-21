"use client";

import Link from "next/link";
import AppHeader, { useBeaconixTheme } from "@/components/AppHeader";
import BillingDocumentForm from "@/components/billing/BillingDocumentForm";

export default function NewQuotationPage() {
  const { isDarkMode, toggleDarkMode } = useBeaconixTheme();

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
            href="/quotations"
            className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            ← Back to Quotations
          </Link>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            New Quotation
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            A unique quotation number will be generated atomically when you save.
          </p>
        </div>

        <BillingDocumentForm type="quotation" />
      </main>
    </div>
  );
}
