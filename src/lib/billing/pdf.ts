import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { BillingItemRecord } from "./types";
import type { IssuerSnapshot, PdfLogoImage } from "../business-profile/types";
import {
  formatIssuerAddressLines,
  normalizeOptionalText,
} from "../business-profile/validation";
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
  issuer?: IssuerSnapshot | null;
  logoImage?: PdfLogoImage | null;
};

/**
 * Renders the top brand header banner. Uses issuer business name & optional logo
 * when present, or preserves the legacy BEACONIX brand banner when absent.
 */
function renderHeaderBanner(params: {
  doc: jsPDF;
  pageWidth: number;
  margin: number;
  fillRgb: [number, number, number];
  docTitle: string;
  documentNumber: string;
  issuer?: IssuerSnapshot | null;
  logoImage?: PdfLogoImage | null;
}): void {
  const { doc, pageWidth, margin, fillRgb, docTitle, documentNumber, issuer, logoImage } =
    params;

  doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
  doc.rect(0, 0, pageWidth, 30, "F");

  let brandTextX = margin;
  if (issuer && logoImage?.dataUrl) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, 6, 22, 18, 2, 2, "F");
      doc.addImage(
        logoImage.dataUrl,
        logoImage.format,
        margin + 1.5,
        7.2,
        19,
        15.6,
        undefined,
        "FAST"
      );
      brandTextX = margin + 26;
    } catch {
      // Fallback cleanly to text-only banner if logo bytes cannot be embedded
      brandTextX = margin;
    }
  }

  const rightTitleReserve = docTitle.length > 12 ? 66 : 56;
  const maxBrandWidth = Math.max(
    50,
    pageWidth - margin * 2 - (brandTextX - margin) - rightTitleReserve
  );
  const displayName = normalizeOptionalText(issuer?.business_name);
  const legalName = normalizeOptionalText(issuer?.legal_name);

  doc.setTextColor(255, 255, 255);
  if (displayName) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(displayName.length > 26 ? 12.5 : 16);
    const titleLines = doc.splitTextToSize(displayName, maxBrandWidth);
    const visibleTitleLines = titleLines.slice(0, 2);
    doc.text(visibleTitleLines, brandTextX, visibleTitleLines.length > 1 ? 12.5 : 15);

    const subText =
      legalName && legalName.toLowerCase() !== displayName.toLowerCase()
        ? legalName
        : normalizeOptionalText(issuer?.website);

    if (subText) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      const subLines = doc.splitTextToSize(subText, maxBrandWidth);
      doc.text(
        subLines[0],
        brandTextX,
        visibleTitleLines.length > 1 ? 24.5 : 22
      );
    }
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.text("BEACONIX", brandTextX, 15.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("Grow with clarity.", brandTextX, 22);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(docTitle.length > 12 ? 15 : 18);
  doc.text(docTitle, pageWidth - margin, 15, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(documentNumber, pageWidth - margin, 22.5, { align: "right" });
}

/**
 * Renders the issuer details block ("FROM") when an issuer snapshot/profile is available.
 * Never prints empty labels. Returns the next available Y coordinate below the block.
 */
function renderIssuerDetailsBlock(params: {
  doc: jsPDF;
  margin: number;
  startY: number;
  maxWidth: number;
  issuer: IssuerSnapshot;
}): number {
  const { doc, margin, startY, maxWidth, issuer } = params;
  let y = startY;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text("FROM", margin, y);
  y += 5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  const nameLines = doc.splitTextToSize(issuer.business_name.trim(), maxWidth);
  doc.text(nameLines, margin, y);
  y += nameLines.length * 4.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);

  const legalName = normalizeOptionalText(issuer.legal_name);
  if (
    legalName &&
    legalName.toLowerCase() !== issuer.business_name.trim().toLowerCase()
  ) {
    const legalLines = doc.splitTextToSize(legalName, maxWidth);
    doc.text(legalLines, margin, y);
    y += legalLines.length * 4.1;
  }

  for (const addrLine of formatIssuerAddressLines(issuer)) {
    const wrapped = doc.splitTextToSize(addrLine, maxWidth);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4.1;
  }

  const contactParts = [
    normalizeOptionalText(issuer.email),
    normalizeOptionalText(issuer.phone),
  ].filter(Boolean);
  if (contactParts.length > 0) {
    const contactLines = doc.splitTextToSize(contactParts.join("  |  "), maxWidth);
    doc.text(contactLines, margin, y);
    y += contactLines.length * 4.1;
  }

  const website = normalizeOptionalText(issuer.website);
  if (website) {
    const webLines = doc.splitTextToSize(website, maxWidth);
    doc.text(webLines, margin, y);
    y += webLines.length * 4.1;
  }

  const taxParts: string[] = [];
  const gstin = normalizeOptionalText(issuer.gstin);
  const taxReg = normalizeOptionalText(issuer.tax_registration_number);
  if (gstin) taxParts.push(`GSTIN: ${gstin}`);
  if (taxReg) taxParts.push(`Tax Reg: ${taxReg}`);
  if (taxParts.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 65, 85);
    const taxLines = doc.splitTextToSize(taxParts.join("  |  "), maxWidth);
    doc.text(taxLines, margin, y);
    y += taxLines.length * 4.1;
  }

  return y + 4;
}

/**
 * Generates a professional, multi-page-safe jsPDF document for either a Quotation or Invoice.
 * Renders issuer details strictly from the provided snapshot/profile without inventing missing fields.
 */
export function buildBillingPdf(data: BillingPdfInput): jsPDF {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const docTitle = data.type === "quotation" ? "QUOTATION" : "INVOICE";

  renderHeaderBanner({
    doc,
    pageWidth,
    margin,
    fillRgb: [29, 78, 216], // Beaconix blue-700
    docTitle,
    documentNumber: data.documentNumber,
    issuer: data.issuer,
    logoImage: data.logoImage,
  });

  // Reset text color
  doc.setTextColor(15, 23, 42);

  // Top Metadata & Issuer/Customer Section
  const sectionTopY = 39;
  const leftColWidth = 96;
  let leftCursorY = sectionTopY;

  if (data.issuer && normalizeOptionalText(data.issuer.business_name)) {
    leftCursorY = renderIssuerDetailsBlock({
      doc,
      margin,
      startY: leftCursorY,
      maxWidth: leftColWidth,
      issuer: data.issuer,
    });
  }

  // Left: Bill To / Prepared For
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    data.type === "quotation" ? "PREPARED FOR" : "BILL TO",
    margin,
    leftCursorY
  );

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  const customerNameLines = doc.splitTextToSize(data.customerName, leftColWidth);
  doc.text(customerNameLines, margin, leftCursorY + 5.5);

  const phoneY = leftCursorY + 5.5 + customerNameLines.length * 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Phone: ${data.customerPhone}`, margin, phoneY);

  // Right: Document Metadata
  const metaLabelX = pageWidth - margin - 54;
  const metaValueX = pageWidth - margin;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text("Status:", metaLabelX, sectionTopY);
  doc.setTextColor(15, 23, 42);
  doc.text(data.status, metaValueX, sectionTopY, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setTextColor(100, 116, 139);
  doc.text("Issue Date:", metaLabelX, sectionTopY + 6);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);
  doc.text(data.issueDate, metaValueX, sectionTopY + 6, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setTextColor(100, 116, 139);
  doc.text(`${data.secondaryDateLabel}:`, metaLabelX, sectionTopY + 12);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);
  doc.text(data.secondaryDate || "—", metaValueX, sectionTopY + 12, {
    align: "right",
  });

  doc.setFont("helvetica", "bold");
  doc.setTextColor(100, 116, 139);
  doc.text("Currency:", metaLabelX, sectionTopY + 18);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);
  doc.text(data.currency, metaValueX, sectionTopY + 18, { align: "right" });

  const cursorY = Math.max(phoneY + 8, sectionTopY + 26);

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

  // Payment Instructions, Notes & Terms with automatic wrapping and multi-page line pagination
  const renderSection = (title: string, body: string) => {
    const lines: string[] = doc.splitTextToSize(body, contentWidth);
    const lineHeight = 4.6;
    const bottomLimit = pageHeight - margin - 8;

    // Keep heading with at least the first line of body text
    if (notesY + 5 + lineHeight > bottomLimit) {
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

    for (const line of lines) {
      if (notesY + lineHeight > bottomLimit) {
        doc.addPage();
        notesY = margin + 6;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
      }
      doc.text(line, margin, notesY);
      notesY += lineHeight;
    }
    notesY += 6;
  };

  const paymentInstructions = normalizeOptionalText(data.issuer?.payment_instructions);
  if (data.type === "invoice" && paymentInstructions) {
    renderSection("Payment Instructions", paymentInstructions);
  }
  if (data.notes) {
    renderSection("Notes", data.notes);
  }
  if (data.terms) {
    renderSection("Terms & Conditions", data.terms);
  }

  // Page numbers in footer (truncate left text safely so long business names never overlap page numbers)
  const issuerFooterName = normalizeOptionalText(data.issuer?.business_name);
  const rawFooterLeft = issuerFooterName
    ? `${issuerFooterName} • ${data.documentNumber} • Powered by Beaconix`
    : `Generated by Beaconix • ${data.documentNumber}`;

  const totalPages = doc.getNumberOfPages();
  const maxFooterWidth = contentWidth - 28;
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    const footerLines: string[] = doc.splitTextToSize(rawFooterLeft, maxFooterWidth);
    const safeFooterLeft =
      footerLines.length > 1
        ? `${footerLines[0].slice(0, Math.max(0, footerLines[0].length - 3)).trimEnd()}...`
        : footerLines[0];
    doc.text(safeFooterLeft, margin, pageHeight - 8);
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

export type PaymentReceiptPdfInput = {
  paymentNumber: string;
  paymentDate: string;
  status: "Completed" | "Reversed";
  customerName: string;
  customerPhone: string;
  invoiceNumber: string;
  currency: string;
  paymentAmount: number;
  paymentMethod: string;
  referenceNumber: string | null;
  remainingBalance: number;
  notes: string | null;
  issuer?: IssuerSnapshot | null;
  logoImage?: PdfLogoImage | null;
};

/**
 * Generates a professional Payment Receipt PDF using jsPDF.
 * Only completed payments can generate a receipt (reversed payments are rejected).
 * Uses ISO currency code formatting (e.g. INR 1,234.50) to avoid missing ₹ glyph in Helvetica.
 */
export function buildPaymentReceiptPdf(data: PaymentReceiptPdfInput): jsPDF {
  if (data.status !== "Completed") {
    throw new Error("A payment receipt can only be generated for a Completed payment.");
  }

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  renderHeaderBanner({
    doc,
    pageWidth,
    margin,
    fillRgb: [21, 128, 61], // Beaconix emerald/green-700 for receipts
    docTitle: "PAYMENT RECEIPT",
    documentNumber: data.paymentNumber,
    issuer: data.issuer,
    logoImage: data.logoImage,
  });

  // Issuer, Customer & Receipt Metadata
  const sectionTopY = 40;
  const leftColWidth = 96;
  let leftCursorY = sectionTopY;

  if (data.issuer && normalizeOptionalText(data.issuer.business_name)) {
    leftCursorY = renderIssuerDetailsBlock({
      doc,
      margin,
      startY: leftCursorY,
      maxWidth: leftColWidth,
      issuer: data.issuer,
    });
  }

  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("RECEIVED FROM", margin, leftCursorY);

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  const nameLines = doc.splitTextToSize(data.customerName, leftColWidth);
  doc.text(nameLines, margin, leftCursorY + 5.5);

  const phoneY = leftCursorY + 5.5 + nameLines.length * 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Phone: ${data.customerPhone}`, margin, phoneY);

  const metaLabelX = pageWidth - margin - 54;
  const metaValueX = pageWidth - margin;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text("Receipt #:", metaLabelX, sectionTopY);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);
  doc.text(data.paymentNumber, metaValueX, sectionTopY, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setTextColor(100, 116, 139);
  doc.text("Payment Date:", metaLabelX, sectionTopY + 6);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);
  doc.text(data.paymentDate, metaValueX, sectionTopY + 6, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setTextColor(100, 116, 139);
  doc.text("Related Invoice:", metaLabelX, sectionTopY + 12);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);
  doc.text(data.invoiceNumber, metaValueX, sectionTopY + 12, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setTextColor(100, 116, 139);
  doc.text("Status:", metaLabelX, sectionTopY + 18);
  doc.setTextColor(21, 128, 61);
  doc.text("Completed", metaValueX, sectionTopY + 18, { align: "right" });

  const cursorY = Math.max(phoneY + 10, sectionTopY + 28);

  // Payment Summary Table
  const detailRows: Array<[string, string]> = [
    ["Invoice Number", data.invoiceNumber],
    ["Payment Method", data.paymentMethod],
    ["Payment Amount", formatCurrencyForPdf(data.paymentAmount, data.currency)],
    [
      "Remaining Invoice Balance",
      formatCurrencyForPdf(data.remainingBalance, data.currency),
    ],
  ];

  if (data.referenceNumber) {
    detailRows.splice(2, 0, ["Reference Number", data.referenceNumber]);
  }

  autoTable(doc, {
    startY: cursorY,
    head: [["Payment Detail", "Value"]],
    body: detailRows,
    margin: { left: margin, right: margin },
    theme: "grid",
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 9.5,
    },
    bodyStyles: {
      fontSize: 9.5,
      textColor: [15, 23, 42],
      cellPadding: 3.5,
    },
    columnStyles: {
      0: { cellWidth: 68, fontStyle: "bold", textColor: [71, 85, 105] },
      1: { cellWidth: "auto", halign: "right" },
    },
  });

  const lastTable = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  let afterY = (lastTable?.finalY ?? cursorY + 40) + 10;

  if (afterY + 24 > pageHeight - margin) {
    doc.addPage();
    afterY = margin + 6;
  }

  // Highlighted Paid Box
  doc.setDrawColor(187, 247, 208);
  doc.setFillColor(240, 253, 244);
  doc.roundedRect(margin, afterY, contentWidth, 18, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(22, 101, 52);
  doc.text("Amount Received", margin + 5, afterY + 11);

  doc.setFontSize(13);
  doc.text(
    formatCurrencyForPdf(data.paymentAmount, data.currency),
    pageWidth - margin - 5,
    afterY + 11.5,
    { align: "right" }
  );

  afterY += 26;

  if (data.notes) {
    const lines = doc.splitTextToSize(data.notes, contentWidth);
    if (afterY + 8 + lines.length * 4.6 > pageHeight - margin - 8) {
      doc.addPage();
      afterY = margin + 6;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text("Notes", margin, afterY);
    afterY += 5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(lines, margin, afterY);
  }

  // Footer (truncate left text safely so long business names never overlap page numbers)
  const issuerFooterName = normalizeOptionalText(data.issuer?.business_name);
  const rawReceiptFooter = issuerFooterName
    ? `${issuerFooterName} • Payment Receipt ${data.paymentNumber} • Powered by Beaconix`
    : `Generated by Beaconix • Payment Receipt ${data.paymentNumber}`;

  const totalPages = doc.getNumberOfPages();
  const maxFooterWidth = contentWidth - 28;
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    const footerLines: string[] = doc.splitTextToSize(rawReceiptFooter, maxFooterWidth);
    const safeReceiptFooter =
      footerLines.length > 1
        ? `${footerLines[0].slice(0, Math.max(0, footerLines[0].length - 3)).trimEnd()}...`
        : footerLines[0];
    doc.text(safeReceiptFooter, margin, pageHeight - 8);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: "right",
    });
  }

  return doc;
}

export function downloadPaymentReceiptPdf(data: PaymentReceiptPdfInput): void {
  const doc = buildPaymentReceiptPdf(data);
  doc.save(`${data.paymentNumber}.pdf`);
}

export function createPaymentReceiptPdfBlobUrl(data: PaymentReceiptPdfInput): string {
  const doc = buildPaymentReceiptPdf(data);
  const blob = doc.output("blob");
  return URL.createObjectURL(blob);
}
