import type {
  AgingBucketSummary,
  CustomerPerformanceRow,
  PaymentReportRow,
  ReceivableInvoiceRow,
  RevenueSeriesPoint,
  RevenueSummaryByCurrency,
} from "./types";
import { AGING_BUCKET_LABELS } from "./types";
import { formatRangeFilenameSlug } from "./calculations";

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Safely encodes a single CSV cell:
 * 1. Neutralizes spreadsheet formula injection by prefixing leading =, +, -, @, \t, \r with `'`.
 * 2. Preserves pure numeric literals (e.g. -125.50 when passed as a number) while still
 *    neutralizing strings that start with formula characters.
 * 3. Applies RFC-4180 quoting & double-quote escaping.
 */
export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";

  let text = String(value);

  // Neutralize formula injection on string cells (or any non-numeric dangerous prefix)
  if (typeof value === "string" && FORMULA_PREFIX_RE.test(text)) {
    text = `'${text}`;
  }

  const needsQuoting =
    text.includes(",") ||
    text.includes('"') ||
    text.includes("\n") ||
    text.includes("\r");

  if (needsQuoting) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Builds UTF-8 CSV content with BOM so Excel opens Unicode cleanly.
 */
export function buildCsvContent(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(",");
  const dataLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(","));
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}\r\n`;
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildRevenueSummaryCsv(params: {
  summary: RevenueSummaryByCurrency | null;
  series: RevenueSeriesPoint[];
  currency: string;
}): string {
  const { summary, series, currency } = params;
  const headers = ["Period", "Currency", "Invoiced Amount", "Collected Amount"];
  const rows: Array<Array<string | number>> = series.map((pt) => [
    pt.period_key,
    currency,
    pt.invoiced.toFixed(2),
    pt.collected.toFixed(2),
  ]);

  if (summary) {
    rows.push([
      "TOTAL (Selected Period)",
      currency,
      summary.total_invoiced.toFixed(2),
      summary.total_collected.toFixed(2),
    ]);
  }

  return buildCsvContent(headers, rows);
}

export function buildReceivablesCsv(rows: ReceivableInvoiceRow[]): string {
  const headers = [
    "Invoice Number",
    "Customer",
    "Issue Date",
    "Due Date",
    "Currency",
    "Invoice Total",
    "Amount Paid",
    "Outstanding Balance",
    "Days Overdue",
    "Aging Bucket",
    "Status",
  ];
  const data = rows.map((r) => [
    r.invoice_number,
    r.customer_name,
    r.issue_date,
    r.due_date ?? "",
    r.currency,
    r.total.toFixed(2),
    r.amount_paid.toFixed(2),
    r.outstanding_amount.toFixed(2),
    r.days_overdue,
    AGING_BUCKET_LABELS[r.aging_bucket],
    r.status,
  ]);
  return buildCsvContent(headers, data);
}

export function buildAgingSummaryCsv(
  buckets: AgingBucketSummary[],
  currency: string
): string {
  const headers = ["Aging Bucket", "Currency", "Invoice Count", "Outstanding Amount"];
  const data = buckets.map((b) => [
    b.label,
    currency,
    b.count,
    b.amount.toFixed(2),
  ]);
  return buildCsvContent(headers, data);
}

export function buildPaymentsCsv(rows: PaymentReportRow[]): string {
  const headers = [
    "Payment Number",
    "Payment Date",
    "Invoice Number",
    "Customer",
    "Payment Method",
    "Currency",
    "Amount",
    "Status",
  ];
  const data = rows.map((p) => [
    p.payment_number,
    p.payment_date,
    p.invoice_number,
    p.customer_name,
    p.payment_method,
    p.currency,
    p.amount.toFixed(2),
    p.status,
  ]);
  return buildCsvContent(headers, data);
}

export function buildCustomerPerformanceCsv(rows: CustomerPerformanceRow[]): string {
  const headers = [
    "Customer Name",
    "Currency",
    "Invoice Count",
    "Total Invoiced",
    "Total Collected",
    "Outstanding Balance",
    "Average Invoice Value",
  ];
  const data = rows.map((c) => [
    c.customer_name,
    c.currency,
    c.invoice_count,
    c.total_invoiced.toFixed(2),
    c.total_collected.toFixed(2),
    c.outstanding_balance.toFixed(2),
    c.average_invoice_value.toFixed(2),
  ]);
  return buildCsvContent(headers, data);
}

export function makeReportFilename(
  reportSlug: string,
  currency: string,
  startDate: string | null,
  endDate: string | null,
  ext: "csv" | "pdf"
): string {
  const rangeSlug = formatRangeFilenameSlug(startDate, endDate);
  const safeCur = currency.trim().toLowerCase().replace(/[^a-z0-9]/g, "") || "all";
  return `beaconix-${reportSlug}-${safeCur}-${rangeSlug}.${ext}`;
}
