"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  createBillingPdfBlobUrl,
  downloadBillingPdf,
  type BillingPdfInput,
} from "@/lib/billing/pdf";

type PdfPreviewModalProps = {
  open: boolean;
  data: BillingPdfInput | null;
  onClose: () => void;
};

export default function PdfPreviewModal({
  open,
  data,
  onClose,
}: PdfPreviewModalProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const blobUrl = useMemo(() => {
    if (!open || !data) return null;
    return createBillingPdfBlobUrl(data);
  }, [open, data]);

  useEffect(() => {
    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [blobUrl]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open || !data || !blobUrl) return null;

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    } else {
      window.open(blobUrl, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`PDF Preview for ${data.documentNumber}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-[#0d0d0d]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-3.5 dark:border-neutral-800">
          <div>
            <h3 className="text-base font-bold text-black dark:text-white">
              PDF Preview — {data.documentNumber}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {data.type === "quotation" ? "Quotation" : "Invoice"} • {data.customerName}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:bg-neutral-800"
            >
              🖨️ Print
            </button>
            <button
              type="button"
              onClick={() => downloadBillingPdf(data)}
              className="rounded-lg bg-black px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
            >
              ⬇️ Download PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:bg-neutral-800"
            >
              Close
            </button>
          </div>
        </div>

        <div className="flex-1 bg-zinc-100 dark:bg-black">
          <iframe
            ref={iframeRef}
            src={blobUrl}
            title={`PDF Preview ${data.documentNumber}`}
            className="h-full w-full border-0"
          />
        </div>
      </div>
    </div>
  );
}
