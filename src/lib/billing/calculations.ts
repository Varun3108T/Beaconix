import Decimal from "decimal.js";
import type {
  CalculatedLineItem,
  DocumentTotals,
  InvoicePaymentSummary,
  InvoiceStatus,
  LineItemInput,
  PaymentMethod,
  PaymentStatus,
  QuotationStatus,
} from "./types";
import { PAYMENT_METHODS } from "./types";

// Configure decimal.js to match PostgreSQL NUMERIC ROUND(..., 2) (half away from zero)
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

function round2(value: Decimal): Decimal {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/**
 * Returns today's local calendar date as YYYY-MM-DD (no UTC shift).
 */
export function getTodayLocalDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysLocalDateString(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Validates optional start/end filter dates (YYYY-MM-DD).
 * Returns an error message when dateFrom > dateTo, otherwise null.
 */
export function validateBillingDateRange(
  dateFrom: string | null | undefined,
  dateTo: string | null | undefined
): string | null {
  const start = (dateFrom ?? "").trim();
  const end = (dateTo ?? "").trim();
  if (start && end && start > end) {
    return "Start date cannot be later than end date.";
  }
  return null;
}

/**
 * Parse a numeric input safely into a Decimal, or return null if invalid.
 */
function parseDecimal(raw: string | number | null | undefined): Decimal | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (trimmed === "") return null;
  try {
    const dec = new Decimal(trimmed);
    if (!dec.isFinite()) return null;
    return dec;
  } catch {
    return null;
  }
}

export type LineCalculationResult = {
  lineSubtotal: Decimal;
  lineDiscount: Decimal;
  taxableAmount: Decimal;
  lineTax: Decimal;
  lineTotal: Decimal;
};

/**
 * Core 5-step line calculation using exact decimal arithmetic:
 * 1. Gross line subtotal = round2(quantity * unit_price)
 * 2. Line discount = round2(lineSubtotal * discount_percent / 100)
 * 3. Taxable amount = lineSubtotal - lineDiscount
 * 4. Line tax = round2(taxableAmount * tax_percent / 100)
 * 5. Final line total = round2(taxableAmount + lineTax)
 */
export function calculateLineAmounts(input: {
  quantity: string | number;
  unit_price: string | number;
  discount_percent?: string | number;
  tax_percent?: string | number;
}): LineCalculationResult {
  const qty = parseDecimal(input.quantity) ?? new Decimal(0);
  const price = parseDecimal(input.unit_price) ?? new Decimal(0);
  const discPct = parseDecimal(input.discount_percent ?? 0) ?? new Decimal(0);
  const taxPct = parseDecimal(input.tax_percent ?? 0) ?? new Decimal(0);

  if (qty.lte(0) || price.lt(0) || discPct.lt(0) || discPct.gt(100) || taxPct.lt(0) || taxPct.gt(100)) {
    const zero = new Decimal(0);
    return {
      lineSubtotal: zero,
      lineDiscount: zero,
      taxableAmount: zero,
      lineTax: zero,
      lineTotal: zero,
    };
  }

  const lineSubtotal = round2(qty.times(price));
  const lineDiscount = round2(lineSubtotal.times(discPct).dividedBy(100));
  const taxableAmount = lineSubtotal.minus(lineDiscount);
  const lineTax = round2(taxableAmount.times(taxPct).dividedBy(100));
  const lineTotal = round2(taxableAmount.plus(lineTax));

  return {
    lineSubtotal,
    lineDiscount,
    taxableAmount,
    lineTax,
    lineTotal,
  };
}

/**
 * Core document totals calculation:
 * 6. Document subtotal = sum(lineSubtotal)
 * 7. Document discount = sum(lineDiscount)
 * 8. Document tax = sum(lineTax)
 * 9. Final document total = round2(subtotal - discount + tax)
 */
export function calculateDocumentTotals(
  items: Array<{
    quantity: string | number;
    unit_price: string | number;
    discount_percent?: string | number;
    tax_percent?: string | number;
  }>
): DocumentTotals {
  let subtotal = new Decimal(0);
  let discountAmount = new Decimal(0);
  let taxAmount = new Decimal(0);

  for (const item of items) {
    const line = calculateLineAmounts(item);
    subtotal = subtotal.plus(line.lineSubtotal);
    discountAmount = discountAmount.plus(line.lineDiscount);
    taxAmount = taxAmount.plus(line.lineTax);
  }

  const total = round2(subtotal.minus(discountAmount).plus(taxAmount));

  return {
    subtotal: round2(subtotal).toNumber(),
    discount_amount: round2(discountAmount).toNumber(),
    tax_amount: round2(taxAmount).toNumber(),
    total: total.toNumber(),
  };
}

/**
 * Validate line items and return normalized authoritative payloads or an error string.
 */
export function validateAndPrepareItems(
  items: LineItemInput[]
): { valid: true; items: CalculatedLineItem[]; totals: DocumentTotals } | { valid: false; error: string } {
  if (items.length === 0) {
    return { valid: false, error: "Please add at least one line item." };
  }

  const prepared: CalculatedLineItem[] = [];
  let docSub = new Decimal(0);
  let docDisc = new Decimal(0);
  let docTax = new Decimal(0);

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const rowLabel = `Item #${i + 1}`;
    const desc = item.description.trim();

    if (!desc) {
      return { valid: false, error: `${rowLabel}: Description is required.` };
    }

    const qty = parseDecimal(item.quantity);
    if (!qty || qty.lte(0)) {
      return { valid: false, error: `${rowLabel}: Quantity must be greater than 0.` };
    }

    const unitPrice = parseDecimal(item.unit_price);
    if (!unitPrice || unitPrice.lt(0)) {
      return { valid: false, error: `${rowLabel}: Unit price must be 0 or greater.` };
    }

    const discPct = item.discount_percent.trim() === "" ? new Decimal(0) : parseDecimal(item.discount_percent);
    if (!discPct || discPct.lt(0) || discPct.gt(100)) {
      return { valid: false, error: `${rowLabel}: Discount % must be between 0 and 100.` };
    }

    const taxPct = item.tax_percent.trim() === "" ? new Decimal(0) : parseDecimal(item.tax_percent);
    if (!taxPct || taxPct.lt(0) || taxPct.gt(100)) {
      return { valid: false, error: `${rowLabel}: Tax % must be between 0 and 100.` };
    }

    const calc = calculateLineAmounts({
      quantity: qty.toString(),
      unit_price: unitPrice.toString(),
      discount_percent: discPct.toString(),
      tax_percent: taxPct.toString(),
    });

    docSub = docSub.plus(calc.lineSubtotal);
    docDisc = docDisc.plus(calc.lineDiscount);
    docTax = docTax.plus(calc.lineTax);

    prepared.push({
      description: desc,
      quantity: qty.toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toNumber(),
      unit: item.unit.trim() || null,
      unit_price: round2(unitPrice).toNumber(),
      discount_percent: discPct.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
      tax_percent: taxPct.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
      line_subtotal: calc.lineSubtotal.toNumber(),
      line_discount: calc.lineDiscount.toNumber(),
      line_tax: calc.lineTax.toNumber(),
      line_total: calc.lineTotal.toNumber(),
    });
  }

  const total = round2(docSub.minus(docDisc).plus(docTax));

  return {
    valid: true,
    items: prepared,
    totals: {
      subtotal: round2(docSub).toNumber(),
      discount_amount: round2(docDisc).toNumber(),
      tax_amount: round2(docTax).toNumber(),
      total: total.toNumber(),
    },
  };
}

/**
 * Format a monetary value with currency code using Intl.NumberFormat.
 */
export function formatCurrency(amount: number | string, currency = "INR"): string {
  const num = Number(amount);
  const safeNum = Number.isFinite(num) ? num : 0;
  const code = (currency || "INR").trim().toUpperCase();
  try {
    return new Intl.NumberFormat(code === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeNum);
  } catch {
    return `${code} ${safeNum.toFixed(2)}`;
  }
}

/**
 * Format currency safely for PDF fonts (jsPDF default Helvetica lacks the ₹ glyph,
 * so using "INR 1,234.50" avoids broken Unicode characters in generated PDFs).
 */
export function formatCurrencyForPdf(amount: number | string, currency = "INR"): string {
  const num = Number(amount);
  const safeNum = Number.isFinite(num) ? num : 0;
  const code = (currency || "INR").trim().toUpperCase();
  const formattedNumber = new Intl.NumberFormat(code === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeNum);
  return `${code} ${formattedNumber}`;
}

/**
 * Derive effective quotation status for display without silently mutating historical rows.
 * A Draft or Sent quotation whose valid_until is before today is displayed as Expired.
 */
export function getEffectiveQuotationStatus(
  status: QuotationStatus,
  validUntil: string | null,
  todayStr = getTodayLocalDateString()
): QuotationStatus {
  if (
    validUntil &&
    validUntil.trim() < todayStr &&
    (status === "Draft" || status === "Sent")
  ) {
    return "Expired";
  }
  return status;
}

/**
 * Derive effective invoice status for display without silently mutating historical rows.
 * Only eligible unpaid issued invoices (Sent, Partially Paid) with due_date < today are Overdue.
 * Draft, Paid, and Cancelled invoices are never marked Overdue.
 */
export function getEffectiveInvoiceStatus(
  status: InvoiceStatus,
  dueDate: string | null,
  todayStr = getTodayLocalDateString()
): InvoiceStatus {
  if (
    dueDate &&
    dueDate.trim() < todayStr &&
    (status === "Sent" || status === "Partially Paid")
  ) {
    return "Overdue";
  }
  return status;
}

/**
 * Calculate authoritative invoice payment metrics using decimal.js:
 * - totalPaid = SUM(Completed payment amounts) (Reversed payments excluded)
 * - outstandingBalance = max(invoiceTotal - totalPaid, 0)
 * - paymentPercentage = round(totalPaid / invoiceTotal * 100) (0 if total is 0)
 */
export function calculateInvoicePaymentSummary(
  invoiceTotalRaw: number | string,
  payments: Array<{ amount: number | string; status: PaymentStatus }>
): InvoicePaymentSummary {
  const invoiceTotal = round2(parseDecimal(invoiceTotalRaw) ?? new Decimal(0));
  let totalPaid = new Decimal(0);

  for (const payment of payments) {
    if (payment.status !== "Completed") continue;
    const amt = parseDecimal(payment.amount);
    if (amt && amt.gt(0)) {
      totalPaid = totalPaid.plus(round2(amt));
    }
  }

  totalPaid = round2(totalPaid);
  const rawOutstanding = round2(invoiceTotal.minus(totalPaid));
  const outstandingBalance = rawOutstanding.lt(0) ? new Decimal(0) : rawOutstanding;

  let paymentPercentage = 0;
  if (invoiceTotal.gt(0)) {
    const pct = totalPaid.dividedBy(invoiceTotal).times(100);
    paymentPercentage = Math.min(100, Math.max(0, pct.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()));
  }

  return {
    invoiceTotal: invoiceTotal.toNumber(),
    totalPaid: totalPaid.toNumber(),
    outstandingBalance: outstandingBalance.toNumber(),
    paymentPercentage,
  };
}

/**
 * Validate a payment entry before submitting to the record_payment RPC.
 */
export function validatePaymentInput(input: {
  invoiceStatus: InvoiceStatus;
  outstandingBalance: number | string;
  amount: string | number;
  paymentDate: string;
  paymentMethod: string;
}): { valid: true; normalizedAmount: number } | { valid: false; error: string } {
  if (input.invoiceStatus === "Draft") {
    return {
      valid: false,
      error: "Cannot record a payment against a Draft invoice. Mark it as Sent first.",
    };
  }

  if (input.invoiceStatus === "Cancelled") {
    return {
      valid: false,
      error: "Cannot record a payment against a Cancelled invoice.",
    };
  }

  const outstanding = round2(parseDecimal(input.outstandingBalance) ?? new Decimal(0));
  if (outstanding.lte(0)) {
    return { valid: false, error: "This invoice is already fully paid." };
  }

  const amt = parseDecimal(input.amount);
  if (!amt || round2(amt).lte(0)) {
    return { valid: false, error: "Payment amount must be greater than zero." };
  }

  const normalizedAmt = round2(amt);
  if (normalizedAmt.gt(outstanding)) {
    return {
      valid: false,
      error: `Payment amount (${normalizedAmt.toFixed(2)}) exceeds the outstanding balance (${outstanding.toFixed(2)}).`,
    };
  }

  if (!input.paymentDate || !input.paymentDate.trim()) {
    return { valid: false, error: "Payment date is required." };
  }

  if (!PAYMENT_METHODS.includes(input.paymentMethod as PaymentMethod)) {
    return { valid: false, error: "Please select a valid payment method." };
  }

  return { valid: true, normalizedAmount: normalizedAmt.toNumber() };
}

type ChronologicalPayment = {
  id: string;
  amount: number | string;
  status: PaymentStatus;
  payment_date: string;
  created_at?: string | null;
  payment_number?: string | null;
};

function comparePaymentsChronologically(a: ChronologicalPayment, b: ChronologicalPayment): number {
  return (
    a.payment_date.localeCompare(b.payment_date) ||
    (a.created_at ?? "").localeCompare(b.created_at ?? "") ||
    (a.payment_number ?? "").localeCompare(b.payment_number ?? "") ||
    a.id.localeCompare(b.id)
  );
}

/**
 * Historical invoice balance remaining immediately after a given payment.
 * Sums Completed payments up to and including the target payment, ordered by
 * (payment_date, created_at, payment_number, id). Reversed payments are excluded.
 * Returns null if the target payment is not a Completed payment in the list.
 */
export function calculateBalanceAfterPayment(
  invoiceTotalRaw: number | string,
  payments: ChronologicalPayment[],
  targetPaymentId: string
): number | null {
  const completed = payments
    .filter((p) => p.status === "Completed")
    .slice()
    .sort(comparePaymentsChronologically);

  const targetIndex = completed.findIndex((p) => p.id === targetPaymentId);
  if (targetIndex === -1) return null;

  const invoiceTotal = round2(parseDecimal(invoiceTotalRaw) ?? new Decimal(0));
  let paid = new Decimal(0);
  for (let i = 0; i <= targetIndex; i++) {
    const amt = parseDecimal(completed[i].amount);
    if (amt && amt.gt(0)) paid = paid.plus(round2(amt));
  }

  const remaining = round2(invoiceTotal.minus(paid));
  return remaining.lt(0) ? 0 : remaining.toNumber();
}

export type CurrencyPaymentMetrics = {
  currency: string;
  totalReceived: number;
  totalOutstanding: number;
  paidInvoicesCount: number;
  partiallyPaidInvoicesCount: number;
  overduePartiallyPaidCount: number;
};

/**
 * Per-currency payment KPIs. Amounts in different currencies are never summed together.
 */
export function calculatePaymentMetricsByCurrency(
  invoices: Array<{
    id: string;
    currency: string;
    total: number | string;
    status: InvoiceStatus;
    due_date: string | null;
  }>,
  payments: Array<{ invoice_id: string; amount: number | string; status: PaymentStatus }>,
  todayStr = getTodayLocalDateString()
): CurrencyPaymentMetrics[] {
  const paymentsByInvoice = new Map<string, Array<{ amount: number | string; status: PaymentStatus }>>();
  for (const p of payments) {
    const list = paymentsByInvoice.get(p.invoice_id) ?? [];
    list.push(p);
    paymentsByInvoice.set(p.invoice_id, list);
  }

  const acc = new Map<
    string,
    { received: Decimal; outstanding: Decimal; paid: number; partial: number; overduePartial: number }
  >();
  const bucket = (code: string) => {
    let entry = acc.get(code);
    if (!entry) {
      entry = { received: new Decimal(0), outstanding: new Decimal(0), paid: 0, partial: 0, overduePartial: 0 };
      acc.set(code, entry);
    }
    return entry;
  };

  for (const inv of invoices) {
    const code = (inv.currency || "INR").trim().toUpperCase();
    const invPayments = paymentsByInvoice.get(inv.id) ?? [];

    // Collections count for every invoice (including later-cancelled ones only if payments remain Completed)
    for (const p of invPayments) {
      if (p.status !== "Completed") continue;
      const amt = parseDecimal(p.amount);
      if (amt && amt.gt(0)) bucket(code).received = bucket(code).received.plus(round2(amt));
    }

    if (inv.status === "Draft" || inv.status === "Cancelled") continue;
    const entry = bucket(code);
    const summary = calculateInvoicePaymentSummary(inv.total, invPayments);

    if (summary.outstandingBalance <= 0 && summary.invoiceTotal > 0) {
      entry.paid += 1;
    } else {
      entry.outstanding = entry.outstanding.plus(summary.outstandingBalance);
      if (summary.totalPaid > 0) {
        entry.partial += 1;
        if (getEffectiveInvoiceStatus(inv.status, inv.due_date, todayStr) === "Overdue") {
          entry.overduePartial += 1;
        }
      }
    }
  }

  return Array.from(acc.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, e]) => ({
      currency,
      totalReceived: round2(e.received).toNumber(),
      totalOutstanding: round2(e.outstanding).toNumber(),
      paidInvoicesCount: e.paid,
      partiallyPaidInvoicesCount: e.partial,
      overduePartiallyPaidCount: e.overduePartial,
    }));
}
