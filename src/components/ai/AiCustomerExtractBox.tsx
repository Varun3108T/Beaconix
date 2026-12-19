"use client";

import { useState } from "react";
import { Sparkles, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import type { AiCustomerExtraction } from "@/lib/ai/schemas";

type Props = {
  disabled?: boolean;
  onApplyCustomer: (draft: AiCustomerExtraction) => void;
};

export default function AiCustomerExtractBox({
  disabled,
  onApplyCustomer,
}: Props) {
  const [open, setOpen] = useState(false);
  const [enquiryText, setEnquiryText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extractedPreview, setExtractedPreview] =
    useState<AiCustomerExtraction | null>(null);

  const handleExtract = async () => {
    if (isLoading || disabled) return;
    setError(null);
    setExtractedPreview(null);

    if (enquiryText.trim().length < 6) {
      setError("Paste a customer enquiry message first.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/ai/extract-customer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enquiryText }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        draft?: AiCustomerExtraction;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.draft) {
        setError(data.error ?? "Unable to extract details right now.");
        return;
      }

      onApplyCustomer(data.draft);
      setExtractedPreview(data.draft);
    } catch {
      setError("Network error while extracting customer details. Please retry.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mb-4 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 dark:border-neutral-800 dark:bg-neutral-950/70">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white rounded"
      >
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Extract from pasted enquiry (AI)
        </span>
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="mt-3 space-y-2.5 border-t border-zinc-200 pt-3 dark:border-neutral-800">
          <textarea
            rows={3}
            value={enquiryText}
            disabled={isLoading || disabled}
            onChange={(e) => setEnquiryText(e.target.value)}
            aria-label="Paste customer enquiry message"
            placeholder="Paste a WhatsApp, SMS, or email enquiry (e.g. Hi, this is Ramesh from Orion Build, +91 98201 44510, need AC duct servicing next Tuesday...)"
            className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-2 text-xs text-black outline-none focus:border-black focus:ring-2 focus:ring-black/10 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:focus:border-white"
          />

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-700 dark:border-neutral-800 dark:bg-neutral-900/80 dark:text-zinc-300"
            >
              <span
                aria-hidden="true"
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500"
              />
              <span>{error}</span>
            </p>
          )}

          {extractedPreview && (
            <div
              role="status"
              className="rounded-md border border-zinc-300 bg-white px-2.5 py-2 text-[11px] text-zinc-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-zinc-300"
            >
              <p className="font-medium text-black dark:text-white">
                Draft filled below — review before clicking Add Customer.
              </p>
              {extractedPreview.suggestedJobTitle && (
                <p className="mt-1">
                  Suggested job: <span className="font-medium">{extractedPreview.suggestedJobTitle}</span>
                </p>
              )}
              {extractedPreview.notes && (
                <p className="mt-0.5 text-zinc-500 dark:text-zinc-400">
                  {extractedPreview.notes}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Fills the form only — nothing is saved automatically.
            </span>
            <button
              type="button"
              onClick={handleExtract}
              disabled={isLoading || disabled}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-black px-3 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Extracting...
                </>
              ) : (
                "Extract details"
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
