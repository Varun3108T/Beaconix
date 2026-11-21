import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { BillingItemRecord } from "./types";
import { formatCurrencyForPdf } from "./calculations";

export type BillingPdfInput = {
  type: "quotation" | "invoice";
  documentNumber: string;
  status: string;
  issueDate: string;
  secondaryDateLabel: string;
  secondaryDate: string | null;
  currency: string;
  customerName: string;
  customerPhone: string;
  items: BillingItemRecord[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  notes: string | null;
  terms: string | null;
};

/**
 * Generates a professional, multi-page-safe jsPDF document for either a Quotation or Invoice.
 * Does not invent business addresses or tax registration numbers that are not in the database.
 */
export function buildBillingPdf(data: BillingPdfInput): jsPDF {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Brand Header Banner
  doc.setFillColor(29, 78, 216); // Beaconix blue-700
  doc.rect(0, 0, pageWidth, 28, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("BEACONIX", margin, 15);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Grow with clarity.", margin, 21);

  const docTitle = data.type === "quotation" ? "QUOTATION" : "INVOICE";
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(docTitle, pageWidth - margin, 15, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(data.documentNumber, pageWidth - margin, 22, { align: "right" });

  // Reset text color
  doc.setTextColor(15, 23, 42);

  // Meta & Customer Section
  let cursorY = 38;

  // Left: Bill To / Prepared For
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(data.type === "quotation" ? "PREPARED FOR" : "BILL TO", margin, cursorY);

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  const customerNameLines = doc.splitTextToSize(data.customerName, 85);
  doc.text(customerNameLines, margin, cursorY + 6);

  const phoneY = cursorY + 6 + customerNameLines.length * 5.2;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Phone: ${data.customerPhone}`, margin, phoneY);

  // Right: Document Metadata
  const metaLabelX = pageWidth - margin - 52;
  const metaValueX = pageWidth - margin;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text("Status:", metaLabelX, cursorY);
  doc.setTextColor(15, 23, 42);
  doc.text(data.status, metaValueX, cursorY, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setTextColor(100, 116, 139);
  doc.text("Issue Date:", metaLabelX, cursorY + 6);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);
  doc.text(data.issueDate, metaValueX, cursorY + 6, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setTextColor(100, 116, 139);
  doc.text(`${data.secondaryDateLabel}:`, metaLabelX, cursorY + 12);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);
  doc.text(data.secondaryDate || "—", metaValueX, cursorY + 12, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setTextColor(100, 116, 139);
  doc.text("Currency:", metaLabelX, cursorY + 18);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);
  doc.text(data.currency, metaValueX, cursorY + 18, { align: "right" });

  cursorY = Math.max(phoneY + 8, cursorY + 26);

  // Line Items Table (auto-wrapping, multi-page safe)
  const tableRows = data.items.map((item, idx) => [
    String(idx + 1),
    item.description,
    item.unit ? `${Number(item.quantity)} ${item.unit}` : String(Number(item.quantity)),
    formatCurrencyForPdf(item.unit_price, data.currency),
    `${Number(item.discount_percent)}%`,
    `${Number(item.tax_percent)}%`,
    formatCurrencyForPdf(item.line_total, data.currency),
  ]);

  autoTable(doc, {
    startY: cursorY,
    head: [["#", "Description", "Qty", "Unit Price", "Disc", "Tax", "Line Total"]],
    body: tableRows,
    margin: { left: margin, right: margin },
    theme: "striped",
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
      halign: "left",
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [15, 23, 42],
      valign: "top",
    },
    columnStyles: {
      0: { cellWidth: 9, halign: "center" },
      1: { cellWidth: "auto" },
      2: { cellWidth: 20, halign: "right" },
      3: { cellWidth: 28, halign: "right" },
      4: { cellWidth: 16, halign: "right" },
      5: { cellWidth: 16, halign: "right" },
      6: { cellWidth: 32, halign: "right", fontStyle: "bold" },
    },
    styles: {
      overflow: "linebreak",
      cellPadding: 2.8,
    },
  });

  // Get Y after table
  const lastTable = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  let afterTableY = (lastTable?.finalY ?? cursorY + 20) + 8;

  // Keep Totals block together (move to next page if near bottom)
  if (afterTableY + 40 > pageHeight - margin) {
    doc.addPage();
    afterTableY = margin + 6;
  }

  const totalsBoxWidth = 82;
  const totalsX = pageWidth - margin - totalsBoxWidth;

  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(totalsX, afterTableY, totalsBoxWidth, 34, 2, 2, "FD");

  const labelColX = totalsX + 4;
  const valColX = totalsX + totalsBoxWidth - 4;
  let tY = afterTableY + 7;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text("Subtotal", labelColX, tY);
  doc.setTextColor(15, 23, 42);
  doc.text(formatCurrencyForPdf(data.subtotal, data.currency), valColX, tY, { align: "right" });

  tY += 6;
  doc.setTextColor(71, 85, 105);
  doc.text("Discount", labelColX, tY);
  doc.setTextColor(15, 23, 42);
  doc.text(`- ${formatCurrencyForPdf(data.discountAmount, data.currency)}`, valColX, tY, { align: "right" });

  tY += 6;
  doc.setTextColor(71, 85, 105);
  doc.text("Tax", labelColX, tY);
  doc.setTextColor(15, 23, 42);
  doc.text(`+ ${formatCurrencyForPdf(data.taxAmount, data.currency)}`, valColX, tY, { align: "right" });

  tY += 3;
  doc.setDrawColor(203, 213, 225);
  doc.line(labelColX, tY, valColX, tY);

  tY += 6.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(29, 78, 216);
  doc.text("Grand Total", labelColX, tY);
  doc.text(formatCurrencyForPdf(data.total, data.currency), valColX, tY, { align: "right" });

  let notesY = afterTableY + 42;

  // Notes & Terms with automatic wrapping and page break checks
  const renderSection = (title: string, body: string) => {
    const lines = doc.splitTextToSize(body, contentWidth);
    const neededHeight = 8 + lines.length * 4.6;
    if (notesY + neededHeight > pageHeight - margin - 8) {
      doc.addPage();
      notesY = margin + 6;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text(title, margin, notesY);
    notesY += 5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(lines, margin, notesY);
    notesY += lines.length * 4.6 + 6;
  };

  if (data.notes) {
    renderSection("Notes", data.notes);
  }
  if (data.terms) {
    renderSection("Terms & Conditions", data.terms);
  }

  // Page numbers in footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Generated by Beaconix • ${data.documentNumber}`,
      margin,
      pageHeight - 8
    );
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 8,
      { align: "right" }
    );
  }

  return doc;
}

export function downloadBillingPdf(data: BillingPdfInput): void {
  const doc = buildBillingPdf(data);
  doc.save(`${data.documentNumber}.pdf`);
}

export function createBillingPdfBlobUrl(data: BillingPdfInput): string {
  const doc = buildBillingPdf(data);
  const blob = doc.output("blob");
  return URL.createObjectURL(blob);
}
