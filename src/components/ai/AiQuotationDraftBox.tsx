"use client";

import { useState } from "react";
import { Sparkles, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import type { AiQuotationDraft } from "@/lib/ai/schemas";

type Props = {
  currency: string;
  disabled?: boolean;
  onApplyDraft: (draft: AiQuotationDraft) => void;
};

export default function AiQuotationDraftBox({
  currency,
  disabled,
  onApplyDraft,
}: Props) {
  const [open, setOpen] = useState(false);
  const [jobDescription, setJobDescription] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (isLoading || disabled) return;
    setError(null);
    setAppliedNotice(null);

    if (jobDescription.trim().length < 10) {
      setError("Describe the job in at least 10 characters first.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/ai/draft-quotation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobDescription, currency }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        draft?: AiQuotationDraft;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.draft) {
        setError(data.error ?? "Unable to generate a draft right now.");
        return;
      }

      onApplyDraft(data.draft);
      setAppliedNotice(
        `Draft loaded (${data.draft.items.length} item${
          data.draft.items.length === 1 ? "" : "s"
        }). Review every line, rate, and GST % before saving — nothing has been saved or sent.`
      );
    } catch {
      setError("Network error while contacting AI drafting. Please retry.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white rounded-md"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-black dark:border-neutral-800 dark:bg-neutral-900 dark:text-white">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-black dark:text-white">
              Draft quotation with AI
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Describe the job to pre-fill editable line items. You review and save.
            </p>
          </div>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="mt-4 space-y-3 border-t border-zinc-200 pt-4 dark:border-neutral-800">
          <label
            htmlFor="ai-quotation-job-desc"
            className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
          >
            Job description
          </label>
          <textarea
            id="ai-quotation-job-desc"
            rows={3}
            value={jobDescription}
            disabled={isLoading || disabled}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="e.g. Annual switchgear maintenance for 2 panels, 12 LED high-bay replacements at ₹1,800 each, plus site inspection visit, 18% GST."
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-black outline-none focus:border-black focus:ring-2 focus:ring-black/10 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:focus:border-white"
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

          {appliedNotice && (
            <p
              role="status"
              className="rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs text-zinc-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-zinc-300"
            >
              {appliedNotice}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              AI only fills draft fields — it never creates or issues a quotation.
            </span>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isLoading || disabled}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-black px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Drafting...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Generate draft items
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
