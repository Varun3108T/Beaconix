"use client";

import { FileText, MessageSquareText, ShieldCheck } from "lucide-react";

export default function AiAssistanceSection() {
  return (
    <section
      id="ai-assistance"
      aria-labelledby="ai-assistance-heading"
      className="border-t border-zinc-200/80 bg-[#fafafa] py-20 sm:py-24 dark:border-neutral-800/80 dark:bg-black"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-500 dark:text-zinc-400">
            Practical AI helpers
          </p>
          <h2
            id="ai-assistance-heading"
            className="mt-3 text-3xl font-semibold tracking-tight text-black sm:text-4xl dark:text-white"
          >
            AI assistance, with you in control.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-zinc-400">
            Speed up the repetitive typing without handing over your billing.
            Beaconix prepares editable drafts that you review and save yourself
            — nothing is ever issued or sent automatically.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-7 dark:border-neutral-800 dark:bg-[#0d0d0d]">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-black dark:border-neutral-800 dark:bg-neutral-900 dark:text-white">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-lg font-semibold tracking-tight text-black dark:text-white">
              Draft quotations from a job description
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Type a plain summary of the site visit or service scope. Beaconix
              breaks it into structured line items, quantities, and GST fields
              inside your quotation form so you can adjust rates and save when
              ready.
            </p>
            <div className="mt-4 rounded-xl border border-zinc-200/80 bg-[#fafafa] p-3.5 text-xs text-zinc-600 dark:border-neutral-800 dark:bg-[#08080a] dark:text-zinc-400">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Editable draft preview
              </p>
              <p className="mt-1.5 text-zinc-800 dark:text-zinc-200">
                &ldquo;Annual maintenance for 2 electrical panels + 10 LED tube
                replacements, 18% GST.&rdquo;
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                → Populates line items, units, GST %, and scope notes for your
                approval.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-7 dark:border-neutral-800 dark:bg-[#0d0d0d]">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-black dark:border-neutral-800 dark:bg-neutral-900 dark:text-white">
              <MessageSquareText className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-lg font-semibold tracking-tight text-black dark:text-white">
              Extract customer details from pasted enquiries
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Paste a WhatsApp message, SMS, or email enquiry from a new lead.
              Beaconix pulls out the customer&apos;s name, phone number, and job
              summary into the Add Customer form so you can check and save in
              seconds.
            </p>
            <div className="mt-4 rounded-xl border border-zinc-200/80 bg-[#fafafa] p-3.5 text-xs text-zinc-600 dark:border-neutral-800 dark:bg-[#08080a] dark:text-zinc-400">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Human-in-the-loop
              </p>
              <p className="mt-1.5 text-zinc-800 dark:text-zinc-200">
                &ldquo;Hi, Ramesh from Orion Build (+91 98201 44510), need AC
                duct servicing next Tuesday.&rdquo;
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                → Pre-fills Name, Phone, and suggested job title without
                auto-saving.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-zinc-600 dark:text-zinc-400">
          <ShieldCheck className="h-4 w-4 shrink-0 text-black dark:text-white" aria-hidden="true" />
          <span>
            AI drafts, you approve. Every quote, invoice, and customer record is
            reviewed and saved by you.
          </span>
        </div>
      </div>
    </section>
  );
}
