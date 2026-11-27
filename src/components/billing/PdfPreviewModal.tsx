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
      <div className="flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-[#303036] dark:bg-[#18181b]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-[#303036]">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              PDF Preview — {data.documentNumber}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {data.type === "quotation" ? "Quotation" : "Invoice"} • {data.customerName}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:hover:bg-[#3f3f46]"
            >
              🖨️ Print
            </button>
            <button
              type="button"
              onClick={() => downloadBillingPdf(data)}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              ⬇️ Download PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:hover:bg-[#3f3f46]"
            >
              Close
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 dark:bg-[#09090b]">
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
