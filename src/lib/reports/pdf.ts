import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatCurrencyForPdf } from "../billing/calculations";
import { formatDateRangeLabel } from "./calculations";
import { makeReportFilename } from "./csv";
import type {
  AgingBucketSummary,
  CustomerPerformanceRow,
  PaymentMethodBreakdown,
  PaymentReportRow,
  PaymentSummaryByCurrency,
  ReceivableInvoiceRow,
  ReceivablesSummaryByCurrency,
  RevenueSeriesPoint,
  RevenueSummaryByCurrency,
} from "./types";
import { AGING_BUCKET_LABELS } from "./types";

function renderReportHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  generatedDate: string,
  currency: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("BEACONIX", 14, 12);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text("Operational Billing & Financial Analytics", 14, 18);

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(title, pageWidth - 14, 12, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Period: ${subtitle} | Currency: ${currency}`, pageWidth - 14, 18, { align: "right" });
  doc.text(`Generated: ${generatedDate}`, pageWidth - 14, 23, { align: "right" });

  return 36;
}

function addPageFooters(doc: jsPDF): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "Beaconix Operational Billing Report — Figures reflect issued invoices & completed payments.",
      14,
      pageHeight - 10
    );
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 14, pageHeight - 10, { align: "right" });
  }
}

function renderKpiBlock(
  doc: jsPDF,
  startY: number,
  kpis: Array<{ label: string; value: string }>
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const usableWidth = pageWidth - margin * 2;
  const gap = 4;
  const colWidth = (usableWidth - gap * (kpis.length - 1)) / kpis.length;

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (colWidth + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, startY, colWidth, 18, 2, 2, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3, startY + 6);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(kpi.value, x + 3, startY + 13.5);
  });

  return startY + 24;
}

export function buildFinancialSummaryPdfDoc(params: {
  summary: RevenueSummaryByCurrency | null;
  series: RevenueSeriesPoint[];
  currency: string;
  startDate: string | null;
  endDate: string | null;
  todayStr: string;
}): jsPDF {
  const { summary, series, currency, startDate, endDate, todayStr } = params;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const rangeLabel = formatDateRangeLabel(startDate, endDate);

  let y = renderReportHeader(doc, "Financial Summary Report", rangeLabel, todayStr, currency);

  y = renderKpiBlock(doc, y, [
    { label: "Total Invoiced", value: formatCurrencyForPdf(summary?.total_invoiced ?? 0, currency) },
    { label: "Total Collected", value: formatCurrencyForPdf(summary?.total_collected ?? 0, currency) },
    { label: "Outstanding", value: formatCurrencyForPdf(summary?.outstanding_balance ?? 0, currency) },
    { label: "Overdue Balance", value: formatCurrencyForPdf(summary?.overdue_balance ?? 0, currency) },
  ]);

  autoTable(doc, {
    startY: y,
    head: [["Period", "Invoiced", "Collected"]],
    body:
      series.length > 0
        ? series.map((pt) => [
            pt.period_key,
            formatCurrencyForPdf(pt.invoiced, currency),
            formatCurrencyForPdf(pt.collected, currency),
          ])
        : [["No billing activity in selected period", "-", "-"]],
    theme: "striped",
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    columnStyles: {
      1: { halign: "right" },
      2: { halign: "right" },
    },
    margin: { left: 14, right: 14, bottom: 18 },
  });

  addPageFooters(doc);
  return doc;
}

export function downloadFinancialSummaryPdf(params: Parameters<typeof buildFinancialSummaryPdfDoc>[0]): void {
  const doc = buildFinancialSummaryPdfDoc(params);
  doc.save(makeReportFilename("financial-summary", params.currency, params.startDate, params.endDate, "pdf"));
}

export function buildReceivablesAgingPdfDoc(params: {
  summary: ReceivablesSummaryByCurrency | null;
  buckets: AgingBucketSummary[];
  rows: ReceivableInvoiceRow[];
  currency: string;
  startDate: string | null;
  endDate: string | null;
  todayStr: string;
}): jsPDF {
  const { summary, buckets, rows, currency, todayStr } = params;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  let y = renderReportHeader(
    doc,
    "Receivables & Aging Report",
    `As of ${todayStr}`,
    todayStr,
    currency
  );

  y = renderKpiBlock(doc, y, [
    { label: "Total Outstanding", value: formatCurrencyForPdf(summary?.total_outstanding ?? 0, currency) },
    { label: "Total Overdue", value: formatCurrencyForPdf(summary?.total_overdue ?? 0, currency) },
    { label: "Current Receivables", value: formatCurrencyForPdf(summary?.current_receivables ?? 0, currency) },
    { label: "Overdue Invoices", value: String(summary?.overdue_count ?? 0) },
  ]);

  autoTable(doc, {
    startY: y,
    head: [["Aging Bucket", "Invoices", "Outstanding Amount"]],
    body: buckets.map((b) => [b.label, String(b.count), formatCurrencyForPdf(b.amount, currency)]),
    theme: "grid",
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } },
    margin: { left: 14, right: 14 },
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40;

  autoTable(doc, {
    startY: lastY + 8,
    head: [["Invoice #", "Customer", "Issue Date", "Due Date", "Total", "Paid", "Outstanding", "Days Overdue", "Aging Bucket", "Status"]],
    body:
      rows.length > 0
        ? rows.map((r) => [
            r.invoice_number,
            r.customer_name,
            r.issue_date,
            r.due_date ?? "-",
            formatCurrencyForPdf(r.total, currency),
            formatCurrencyForPdf(r.amount_paid, currency),
            formatCurrencyForPdf(r.outstanding_amount, currency),
            String(r.days_overdue),
            AGING_BUCKET_LABELS[r.aging_bucket],
            r.status,
          ])
        : [["No open receivables", "", "", "", "", "", "", "", "", ""]],
    theme: "striped",
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.5 },
    columnStyles: {
      4: { halign: "right" },
      5: { halign: "right" },
      6: { halign: "right" },
      7: { halign: "right" },
    },
    margin: { left: 14, right: 14, bottom: 18 },
  });

  addPageFooters(doc);
  return doc;
}

export function downloadReceivablesAgingPdf(params: Parameters<typeof buildReceivablesAgingPdfDoc>[0]): void {
  const doc = buildReceivablesAgingPdfDoc(params);
  doc.save(makeReportFilename("receivables-aging", params.currency, params.startDate, params.endDate, "pdf"));
}

export function buildPaymentAnalyticsPdfDoc(params: {
  summary: PaymentSummaryByCurrency | null;
  methods: PaymentMethodBreakdown[];
  rows: PaymentReportRow[];
  currency: string;
  startDate: string | null;
  endDate: string | null;
  todayStr: string;
}): jsPDF {
  const { summary, methods, rows, currency, startDate, endDate, todayStr } = params;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const rangeLabel = formatDateRangeLabel(startDate, endDate);

  let y = renderReportHeader(doc, "Payment Analytics Report", rangeLabel, todayStr, currency);

  y = renderKpiBlock(doc, y, [
    { label: "Total Collected", value: formatCurrencyForPdf(summary?.total_collected ?? 0, currency) },
    { label: "Completed Payments", value: String(summary?.transaction_count ?? 0) },
    { label: "Average Payment", value: formatCurrencyForPdf(summary?.average_payment ?? 0, currency) },
    {
      label: "Reversed (Audit)",
      value: `${summary?.reversed_count ?? 0} (${formatCurrencyForPdf(summary?.reversed_amount ?? 0, currency)})`,
    },
  ]);

  autoTable(doc, {
    startY: y,
    head: [["Payment Method", "Completed Count", "Total Collected"]],
    body:
      methods.length > 0
        ? methods.map((m) => [
            m.payment_method,
            String(m.transaction_count),
            formatCurrencyForPdf(m.total_amount, currency),
          ])
        : [["No completed payments in period", "0", formatCurrencyForPdf(0, currency)]],
    theme: "grid",
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } },
    margin: { left: 14, right: 14 },
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 36;

  autoTable(doc, {
    startY: lastY + 8,
    head: [["Payment #", "Date", "Invoice #", "Customer", "Method", "Amount", "Status"]],
    body:
      rows.length > 0
        ? rows.map((p) => [
            p.payment_number,
            p.payment_date,
            p.invoice_number,
            p.customer_name,
            p.payment_method,
            formatCurrencyForPdf(p.amount, currency),
            p.status,
          ])
        : [["No payments in selected period", "", "", "", "", "", ""]],
    theme: "striped",
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    columnStyles: { 5: { halign: "right" } },
    margin: { left: 14, right: 14, bottom: 18 },
  });

  addPageFooters(doc);
  return doc;
}

export function downloadPaymentAnalyticsPdf(params: Parameters<typeof buildPaymentAnalyticsPdfDoc>[0]): void {
  const doc = buildPaymentAnalyticsPdfDoc(params);
  doc.save(makeReportFilename("payment-analytics", params.currency, params.startDate, params.endDate, "pdf"));
}

export function buildCustomerPerformancePdfDoc(params: {
  rows: CustomerPerformanceRow[];
  currency: string;
  startDate: string | null;
  endDate: string | null;
  todayStr: string;
}): jsPDF {
  const { rows, currency, startDate, endDate, todayStr } = params;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const rangeLabel = formatDateRangeLabel(startDate, endDate);

  const y = renderReportHeader(doc, "Customer Performance Report", rangeLabel, todayStr, currency);

  autoTable(doc, {
    startY: y,
    head: [["Customer", "Invoices", "Total Invoiced", "Total Collected", "Outstanding", "Avg Invoice"]],
    body:
      rows.length > 0
        ? rows.map((c) => [
            c.customer_name,
            String(c.invoice_count),
            formatCurrencyForPdf(c.total_invoiced, currency),
            formatCurrencyForPdf(c.total_collected, currency),
            formatCurrencyForPdf(c.outstanding_balance, currency),
            formatCurrencyForPdf(c.average_invoice_value, currency),
          ])
        : [["No customer billing activity in selected period", "", "", "", "", ""]],
    theme: "striped",
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    columnStyles: {
      1: { halign: "right" },
      2: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right" },
    },
    margin: { left: 14, right: 14, bottom: 18 },
  });

  addPageFooters(doc);
  return doc;
}

export function downloadCustomerPerformancePdf(params: Parameters<typeof buildCustomerPerformancePdfDoc>[0]): void {
  const doc = buildCustomerPerformancePdfDoc(params);
  doc.save(makeReportFilename("customer-performance", params.currency, params.startDate, params.endDate, "pdf"));
}
