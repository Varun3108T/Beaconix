import Decimal from "decimal.js";
import type { InvoiceStatus, PaymentMethod, PaymentStatus } from "../billing/types";
import type {
  AgingBucketKey,
  AgingBucketSummary,
  CustomerPerformanceRow,
  PaymentMethodBreakdown,
  PaymentReportRow,
  PaymentSummaryByCurrency,
  ReceivableInvoiceRow,
  ReceivablesSummaryByCurrency,
  ReportDatePreset,
  RevenueSummaryByCurrency,
} from "./types";
import { AGING_BUCKET_LABELS } from "./types";

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

function round2(value: Decimal): Decimal {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

function toDec(value: number | string | null | undefined): Decimal {
  if (value === null || value === undefined || value === "") return new Decimal(0);
  try {
    const d = new Decimal(value);
    return d.isFinite() ? d : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates that a string is a real YYYY-MM-DD calendar date.
 */
export function isValidIsoDate(value: string | null | undefined): value is string {
  if (!value || !ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseIsoUtc(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/**
 * Validates a date range filter. Allows open-ended All time (both null),
 * or valid ISO dates where startDate <= endDate.
 */
export function validateDateRange(
  startDate: string | null,
  endDate: string | null
): { valid: true } | { valid: false; error: string } {
  if (startDate !== null && !isValidIsoDate(startDate)) {
    return { valid: false, error: "Start date must be a valid YYYY-MM-DD date." };
  }
  if (endDate !== null && !isValidIsoDate(endDate)) {
    return { valid: false, error: "End date must be a valid YYYY-MM-DD date." };
  }
  if (startDate && endDate && startDate > endDate) {
    return { valid: false, error: "Start date cannot be later than end date." };
  }
  return { valid: true };
}

/**
 * Deterministically resolves a date preset relative to `todayStr` (YYYY-MM-DD).
 * Week starts on Monday (ISO week) through Sunday.
 */
export function resolveDatePreset(
  preset: ReportDatePreset,
  todayStr: string
): { startDate: string | null; endDate: string | null } {
  if (preset === "all_time") {
    return { startDate: null, endDate: null };
  }

  const today = parseIsoUtc(todayStr);
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth(); // 0..11

  switch (preset) {
    case "today":
      return { startDate: todayStr, endDate: todayStr };

    case "this_week": {
      const dayOfWeek = today.getUTCDay(); // 0 = Sun, 1 = Mon, ...
      const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const monday = new Date(Date.UTC(year, month, today.getUTCDate() + offsetToMonday));
      const sunday = new Date(Date.UTC(year, month, today.getUTCDate() + offsetToMonday + 6));
      return { startDate: formatUtcDate(monday), endDate: formatUtcDate(sunday) };
    }

    case "this_month": {
      const start = new Date(Date.UTC(year, month, 1));
      const end = new Date(Date.UTC(year, month + 1, 0));
      return { startDate: formatUtcDate(start), endDate: formatUtcDate(end) };
    }

    case "last_month": {
      const start = new Date(Date.UTC(year, month - 1, 1));
      const end = new Date(Date.UTC(year, month, 0));
      return { startDate: formatUtcDate(start), endDate: formatUtcDate(end) };
    }

    case "this_quarter": {
      const quarterStartMonth = Math.floor(month / 3) * 3;
      const start = new Date(Date.UTC(year, quarterStartMonth, 1));
      const end = new Date(Date.UTC(year, quarterStartMonth + 3, 0));
      return { startDate: formatUtcDate(start), endDate: formatUtcDate(end) };
    }

    case "this_year": {
      const start = new Date(Date.UTC(year, 0, 1));
      const end = new Date(Date.UTC(year, 11, 31));
      return { startDate: formatUtcDate(start), endDate: formatUtcDate(end) };
    }

    case "custom":
    default:
      return { startDate: todayStr, endDate: todayStr };
  }
}

/**
 * Exact calendar day difference: todayStr - dueDateStr.
 * Returns 0 when dueDate is null or on/after today.
 */
export function calculateDaysOverdue(
  dueDateStr: string | null,
  todayStr: string
): number {
  if (!dueDateStr || !isValidIsoDate(dueDateStr) || !isValidIsoDate(todayStr)) {
    return 0;
  }
  if (dueDateStr >= todayStr) return 0;
  const dueMs = parseIsoUtc(dueDateStr).getTime();
  const todayMs = parseIsoUtc(todayStr).getTime();
  return Math.max(0, Math.round((todayMs - dueMs) / 86_400_000));
}

/**
 * Maps days overdue into 5 mutually exclusive aging buckets:
 * - <= 0  -> not_yet_due
 * - 1..30 -> days_1_30
 * - 31..60 -> days_31_60
 * - 61..90 -> days_61_90
 * - > 90 -> days_over_90
 */
export function classifyAgingBucket(daysOverdue: number): AgingBucketKey {
  if (daysOverdue <= 0) return "not_yet_due";
  if (daysOverdue <= 30) return "days_1_30";
  if (daysOverdue <= 60) return "days_31_60";
  if (daysOverdue <= 90) return "days_61_90";
  return "days_over_90";
}

/**
 * Computes percentage change vs previous period.
 * Returns null if previous is 0 (avoids misleading division by zero).
 */
export function computePeriodDeltaPercent(
  current: number | string,
  previous: number | string
): number | null {
  const curr = toDec(current);
  const prev = toDec(previous);
  if (prev.eq(0)) return null;
  return curr.minus(prev).dividedBy(prev).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toNumber();
}

export function extractAgingBuckets(
  summary: ReceivablesSummaryByCurrency | null
): AgingBucketSummary[] {
  return [
    {
      key: "not_yet_due",
      label: AGING_BUCKET_LABELS.not_yet_due,
      amount: summary?.bucket_not_yet_due_amount ?? 0,
      count: summary?.bucket_not_yet_due_count ?? 0,
    },
    {
      key: "days_1_30",
      label: AGING_BUCKET_LABELS.days_1_30,
      amount: summary?.bucket_1_30_amount ?? 0,
      count: summary?.bucket_1_30_count ?? 0,
    },
    {
      key: "days_31_60",
      label: AGING_BUCKET_LABELS.days_31_60,
      amount: summary?.bucket_31_60_amount ?? 0,
      count: summary?.bucket_31_60_count ?? 0,
    },
    {
      key: "days_61_90",
      label: AGING_BUCKET_LABELS.days_61_90,
      amount: summary?.bucket_61_90_amount ?? 0,
      count: summary?.bucket_61_90_count ?? 0,
    },
    {
      key: "days_over_90",
      label: AGING_BUCKET_LABELS.days_over_90,
      amount: summary?.bucket_over_90_amount ?? 0,
      count: summary?.bucket_over_90_count ?? 0,
    },
  ];
}

export function formatDateRangeLabel(
  startDate: string | null,
  endDate: string | null
): string {
  if (!startDate && !endDate) return "All time";
  if (startDate && endDate && startDate === endDate) return startDate;
  if (startDate && endDate) return `${startDate} to ${endDate}`;
  if (startDate) return `From ${startDate}`;
  return `Up to ${endDate}`;
}

export function formatRangeFilenameSlug(
  startDate: string | null,
  endDate: string | null
): string {
  if (!startDate && !endDate) return "all-time";
  if (startDate && endDate) return `${startDate}_to_${endDate}`;
  return startDate ?? endDate ?? "custom";
}

// ============================================================================
// Pure in-memory reporting calculation engines (mirroring PostgreSQL RPC logic)
// Used for unit testing financial accuracy with decimal.js and deterministic dates
// ============================================================================

export type ReportInvoiceInput = {
  id: string;
  invoice_number: string;
  customer_id: string;
  customer_name: string;
  issue_date: string;
  due_date: string | null;
  status: InvoiceStatus;
  currency: string;
  total: number | string;
};

export type ReportPaymentInput = {
  id: string;
  payment_number: string;
  invoice_id: string;
  payment_date: string;
  payment_method: PaymentMethod;
  amount: number | string;
  status: PaymentStatus;
};

function isInDateRange(
  dateStr: string,
  startDate: string | null,
  endDate: string | null
): boolean {
  if (startDate && dateStr < startDate) return false;
  if (endDate && dateStr > endDate) return false;
  return true;
}

export function computeFinancialReportInMemory(params: {
  invoices: ReportInvoiceInput[];
  payments: ReportPaymentInput[];
  startDate: string | null;
  endDate: string | null;
  todayStr: string;
}): {
  currencies: string[];
  revenueByCurrency: Record<string, RevenueSummaryByCurrency>;
  receivablesByCurrency: Record<string, ReceivablesSummaryByCurrency>;
  receivablesRows: ReceivableInvoiceRow[];
  paymentSummaryByCurrency: Record<string, PaymentSummaryByCurrency>;
  paymentMethods: PaymentMethodBreakdown[];
  paymentRows: PaymentReportRow[];
  customerPerformance: CustomerPerformanceRow[];
} {
  const { invoices, payments, startDate, endDate, todayStr } = params;

  const invoiceMap = new Map<string, ReportInvoiceInput>();
  for (const inv of invoices) {
    invoiceMap.set(inv.id, inv);
  }

  // Completed payments summed per invoice (all-time, for accurate open balance)
  const paidByInvoice = new Map<string, Decimal>();
  for (const p of payments) {
    if (p.status !== "Completed") continue;
    const prev = paidByInvoice.get(p.invoice_id) ?? new Decimal(0);
    paidByInvoice.set(p.invoice_id, round2(prev.plus(toDec(p.amount))));
  }

  // Issued invoices exclude Draft and Cancelled
  const issuedInvoices = invoices.filter(
    (inv) => inv.status !== "Draft" && inv.status !== "Cancelled"
  );

  const periodInvoices = issuedInvoices.filter((inv) =>
    isInDateRange(inv.issue_date, startDate, endDate)
  );

  // Previous period bounds for comparison
  let prevStart: string | null = null;
  let prevEnd: string | null = null;
  if (startDate && endDate) {
    const startDt = parseIsoUtc(startDate);
    const endDt = parseIsoUtc(endDate);
    const spanDays = Math.round((endDt.getTime() - startDt.getTime()) / 86_400_000) + 1;
    const prevEndDt = new Date(startDt.getTime() - 86_400_000);
    const prevStartDt = new Date(startDt.getTime() - spanDays * 86_400_000);
    prevStart = formatUtcDate(prevStartDt);
    prevEnd = formatUtcDate(prevEndDt);
  }

  const currencySet = new Set<string>();
  for (const inv of issuedInvoices) currencySet.add(inv.currency.trim());
  for (const p of payments) {
    const inv = invoiceMap.get(p.invoice_id);
    if (inv) currencySet.add(inv.currency.trim());
  }
  const currencies = Array.from(currencySet).sort();

  // Open receivables (current snapshot as of todayStr)
  const receivablesRows: ReceivableInvoiceRow[] = [];
  for (const inv of issuedInvoices) {
    const totalDec = round2(toDec(inv.total));
    const paidDec = paidByInvoice.get(inv.id) ?? new Decimal(0);
    const rawOutstanding = round2(totalDec.minus(paidDec));
    if (rawOutstanding.lte(0)) continue;

    const daysOverdue = calculateDaysOverdue(inv.due_date, todayStr);
    const bucket = classifyAgingBucket(daysOverdue);
    const effectiveStatus: InvoiceStatus =
      daysOverdue > 0 ? "Overdue" : paidDec.gt(0) ? "Partially Paid" : "Sent";

    receivablesRows.push({
      id: inv.id,
      invoice_number: inv.invoice_number,
      customer_name: inv.customer_name,
      issue_date: inv.issue_date,
      due_date: inv.due_date,
      currency: inv.currency.trim(),
      total: totalDec.toNumber(),
      amount_paid: paidDec.toNumber(),
      outstanding_amount: rawOutstanding.toNumber(),
      days_overdue: daysOverdue,
      aging_bucket: bucket,
      status: effectiveStatus,
    });
  }

  // Payment rows in period
  const paymentRows: PaymentReportRow[] = [];
  for (const p of payments) {
    if (!isInDateRange(p.payment_date, startDate, endDate)) continue;
    const inv = invoiceMap.get(p.invoice_id);
    if (!inv) continue;
    paymentRows.push({
      id: p.id,
      payment_number: p.payment_number,
      invoice_id: p.invoice_id,
      invoice_number: inv.invoice_number,
      customer_name: inv.customer_name,
      payment_date: p.payment_date,
      payment_method: p.payment_method,
      currency: inv.currency.trim(),
      amount: round2(toDec(p.amount)).toNumber(),
      status: p.status,
    });
  }

  const revenueByCurrency: Record<string, RevenueSummaryByCurrency> = {};
  const receivablesByCurrency: Record<string, ReceivablesSummaryByCurrency> = {};
  const paymentSummaryByCurrency: Record<string, PaymentSummaryByCurrency> = {};
  const paymentMethods: PaymentMethodBreakdown[] = [];

  for (const cur of currencies) {
    const curPeriodInvoices = periodInvoices.filter((i) => i.currency.trim() === cur);
    const totalInvoiced = round2(
      curPeriodInvoices.reduce((acc, i) => acc.plus(toDec(i.total)), new Decimal(0))
    );

    const curPeriodPayments = paymentRows.filter((p) => p.currency === cur);
    const completedPeriodPayments = curPeriodPayments.filter((p) => p.status === "Completed");
    const reversedPeriodPayments = curPeriodPayments.filter((p) => p.status === "Reversed");

    const totalCollected = round2(
      completedPeriodPayments.reduce((acc, p) => acc.plus(toDec(p.amount)), new Decimal(0))
    );
    const reversedAmount = round2(
      reversedPeriodPayments.reduce((acc, p) => acc.plus(toDec(p.amount)), new Decimal(0))
    );
    const avgPayment =
      completedPeriodPayments.length > 0
        ? round2(totalCollected.dividedBy(completedPeriodPayments.length))
        : new Decimal(0);

    const prevInvoiced = prevStart && prevEnd
      ? round2(
          issuedInvoices
            .filter(
              (i) =>
                i.currency.trim() === cur &&
                isInDateRange(i.issue_date, prevStart, prevEnd)
            )
            .reduce((acc, i) => acc.plus(toDec(i.total)), new Decimal(0))
        )
      : new Decimal(0);

    const prevCollected = prevStart && prevEnd
      ? round2(
          payments
            .filter((p) => {
              const inv = invoiceMap.get(p.invoice_id);
              return (
                inv &&
                inv.currency.trim() === cur &&
                p.status === "Completed" &&
                isInDateRange(p.payment_date, prevStart, prevEnd)
              );
            })
            .reduce((acc, p) => acc.plus(toDec(p.amount)), new Decimal(0))
        )
      : new Decimal(0);

    const curReceivables = receivablesRows.filter((r) => r.currency === cur);
    const totalOutstanding = round2(
      curReceivables.reduce((acc, r) => acc.plus(toDec(r.outstanding_amount)), new Decimal(0))
    );
    const totalOverdue = round2(
      curReceivables
        .filter((r) => r.days_overdue > 0)
        .reduce((acc, r) => acc.plus(toDec(r.outstanding_amount)), new Decimal(0))
    );
    const currentReceivables = round2(totalOutstanding.minus(totalOverdue));

    const bucketAgg = (key: AgingBucketKey) => {
      const matching = curReceivables.filter((r) => r.aging_bucket === key);
      return {
        amount: round2(
          matching.reduce((acc, r) => acc.plus(toDec(r.outstanding_amount)), new Decimal(0))
        ).toNumber(),
        count: matching.length,
      };
    };

    const bNotYetDue = bucketAgg("not_yet_due");
    const b130 = bucketAgg("days_1_30");
    const b3160 = bucketAgg("days_31_60");
    const b6190 = bucketAgg("days_61_90");
    const bOver90 = bucketAgg("days_over_90");

    revenueByCurrency[cur] = {
      currency: cur,
      total_invoiced: totalInvoiced.toNumber(),
      invoice_count: curPeriodInvoices.length,
      total_collected: totalCollected.toNumber(),
      outstanding_balance: totalOutstanding.toNumber(),
      overdue_balance: totalOverdue.toNumber(),
      prev_invoiced: prevInvoiced.toNumber(),
      prev_collected: prevCollected.toNumber(),
    };

    receivablesByCurrency[cur] = {
      currency: cur,
      total_outstanding: totalOutstanding.toNumber(),
      total_overdue: totalOverdue.toNumber(),
      current_receivables: currentReceivables.toNumber(),
      overdue_count: curReceivables.filter((r) => r.days_overdue > 0).length,
      partially_paid_count: curReceivables.filter((r) => r.amount_paid > 0).length,
      unpaid_count: curReceivables.filter((r) => r.amount_paid === 0).length,
      bucket_not_yet_due_amount: bNotYetDue.amount,
      bucket_not_yet_due_count: bNotYetDue.count,
      bucket_1_30_amount: b130.amount,
      bucket_1_30_count: b130.count,
      bucket_31_60_amount: b3160.amount,
      bucket_31_60_count: b3160.count,
      bucket_61_90_amount: b6190.amount,
      bucket_61_90_count: b6190.count,
      bucket_over_90_amount: bOver90.amount,
      bucket_over_90_count: bOver90.count,
    };

    paymentSummaryByCurrency[cur] = {
      currency: cur,
      total_collected: totalCollected.toNumber(),
      transaction_count: completedPeriodPayments.length,
      average_payment: avgPayment.toNumber(),
      reversed_amount: reversedAmount.toNumber(),
      reversed_count: reversedPeriodPayments.length,
    };

    // Method breakdown (Completed payments only)
    const methodMap = new Map<PaymentMethod, { count: number; total: Decimal }>();
    for (const p of completedPeriodPayments) {
      const entry = methodMap.get(p.payment_method) ?? { count: 0, total: new Decimal(0) };
      entry.count += 1;
      entry.total = round2(entry.total.plus(toDec(p.amount)));
      methodMap.set(p.payment_method, entry);
    }
    for (const [method, agg] of methodMap.entries()) {
      paymentMethods.push({
        currency: cur,
        payment_method: method,
        transaction_count: agg.count,
        total_amount: agg.total.toNumber(),
      });
    }
  }

  // Customer performance per (customer_id, currency)
  const customerMap = new Map<
    string,
    {
      customer_id: string;
      customer_name: string;
      currency: string;
      invoice_count: number;
      total_invoiced: Decimal;
      total_collected: Decimal;
      outstanding_balance: Decimal;
    }
  >();

  const ensureCustomer = (customerId: string, customerName: string, currency: string) => {
    const key = `${customerId}::${currency}`;
    let entry = customerMap.get(key);
    if (!entry) {
      entry = {
        customer_id: customerId,
        customer_name: customerName,
        currency,
        invoice_count: 0,
        total_invoiced: new Decimal(0),
        total_collected: new Decimal(0),
        outstanding_balance: new Decimal(0),
      };
      customerMap.set(key, entry);
    }
    return entry;
  };

  for (const inv of periodInvoices) {
    const entry = ensureCustomer(inv.customer_id, inv.customer_name, inv.currency.trim());
    entry.invoice_count += 1;
    entry.total_invoiced = round2(entry.total_invoiced.plus(toDec(inv.total)));
  }

  for (const p of paymentRows) {
    if (p.status !== "Completed") continue;
    const inv = invoiceMap.get(p.invoice_id);
    if (!inv) continue;
    const entry = ensureCustomer(inv.customer_id, inv.customer_name, p.currency);
    entry.total_collected = round2(entry.total_collected.plus(toDec(p.amount)));
  }

  for (const r of receivablesRows) {
    const inv = invoiceMap.get(r.id);
    if (!inv) continue;
    const entry = ensureCustomer(inv.customer_id, r.customer_name, r.currency);
    entry.outstanding_balance = round2(entry.outstanding_balance.plus(toDec(r.outstanding_amount)));
  }

  const customerPerformance: CustomerPerformanceRow[] = Array.from(customerMap.values())
    .map((c) => ({
      customer_id: c.customer_id,
      customer_name: c.customer_name,
      currency: c.currency,
      invoice_count: c.invoice_count,
      total_invoiced: c.total_invoiced.toNumber(),
      total_collected: c.total_collected.toNumber(),
      outstanding_balance: c.outstanding_balance.toNumber(),
      average_invoice_value:
        c.invoice_count > 0
          ? round2(c.total_invoiced.dividedBy(c.invoice_count)).toNumber()
          : 0,
    }))
    .sort((a, b) => {
      if (b.total_invoiced !== a.total_invoiced) return b.total_invoiced - a.total_invoiced;
      if (b.total_collected !== a.total_collected) return b.total_collected - a.total_collected;
      return a.customer_name.localeCompare(b.customer_name);
    });

  return {
    currencies,
    revenueByCurrency,
    receivablesByCurrency,
    receivablesRows,
    paymentSummaryByCurrency,
    paymentMethods,
    paymentRows,
    customerPerformance,
  };
}
