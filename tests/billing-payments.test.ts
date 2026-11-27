import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateBalanceAfterPayment,
  calculatePaymentMetricsByCurrency,
  calculateDocumentTotals,
  calculateInvoicePaymentSummary,
  calculateLineAmounts,
  getEffectiveInvoiceStatus,
  validateBillingDateRange,
  validatePaymentInput,
} from "../src/lib/billing/calculations";
import {
  buildBillingPdf,
  buildPaymentReceiptPdf,
} from "../src/lib/billing/pdf";

test("Decimal billing calculations avoid floating-point drift", () => {
  const line = calculateLineAmounts({
    quantity: "3",
    unit_price: "0.10",
    discount_percent: "0",
    tax_percent: "0",
  });
  assert.equal(line.lineTotal.toNumber(), 0.3);

  const totals = calculateDocumentTotals([
    { quantity: "2", unit_price: "1500.50", discount_percent: "10", tax_percent: "18" },
    { quantity: "1", unit_price: "499.99", discount_percent: "0", tax_percent: "5" },
  ]);
  // Line 1: sub 3001.00, disc 300.10, taxable 2700.90, tax 486.16, total 3187.06
  // Line 2: sub 499.99, disc 0.00, taxable 499.99, tax 25.00, total 524.99
  assert.equal(totals.subtotal, 3500.99);
  assert.equal(totals.discount_amount, 300.1);
  assert.equal(totals.tax_amount, 511.16);
  assert.equal(totals.total, 3712.05);
});

test("Partial payment and multiple payments calculation", () => {
  const partial = calculateInvoicePaymentSummary(1000, [
    { amount: 250.25, status: "Completed" },
  ]);
  assert.equal(partial.totalPaid, 250.25);
  assert.equal(partial.outstandingBalance, 749.75);
  assert.equal(partial.paymentPercentage, 25);

  const multi = calculateInvoicePaymentSummary(1000, [
    { amount: 250.25, status: "Completed" },
    { amount: 349.75, status: "Completed" },
    { amount: 400.0, status: "Completed" },
  ]);
  assert.equal(multi.totalPaid, 1000);
  assert.equal(multi.outstandingBalance, 0);
  assert.equal(multi.paymentPercentage, 100);
});

test("Reversed payments are excluded from total_paid and recalculate balance", () => {
  const afterReversal = calculateInvoicePaymentSummary(1000, [
    { amount: 600, status: "Completed" },
    { amount: 400, status: "Reversed" },
  ]);
  assert.equal(afterReversal.totalPaid, 600);
  assert.equal(afterReversal.outstandingBalance, 400);
  assert.equal(afterReversal.paymentPercentage, 60);
});

test("Overpayment, zero, draft, and cancelled invoice payments are rejected", () => {
  const overpay = validatePaymentInput({
    invoiceStatus: "Sent",
    outstandingBalance: 500,
    amount: "500.01",
    paymentDate: "2026-11-22",
    paymentMethod: "UPI",
  });
  assert.equal(overpay.valid, false);

  const zeroPay = validatePaymentInput({
    invoiceStatus: "Sent",
    outstandingBalance: 500,
    amount: "0",
    paymentDate: "2026-11-22",
    paymentMethod: "Cash",
  });
  assert.equal(zeroPay.valid, false);

  const draftPay = validatePaymentInput({
    invoiceStatus: "Draft",
    outstandingBalance: 500,
    amount: "100",
    paymentDate: "2026-11-22",
    paymentMethod: "Cash",
  });
  assert.equal(draftPay.valid, false);

  const cancelledPay = validatePaymentInput({
    invoiceStatus: "Cancelled",
    outstandingBalance: 500,
    amount: "100",
    paymentDate: "2026-11-22",
    paymentMethod: "Cash",
  });
  assert.equal(cancelledPay.valid, false);

  const validPay = validatePaymentInput({
    invoiceStatus: "Partially Paid",
    outstandingBalance: 500,
    amount: "500.00",
    paymentDate: "2026-11-22",
    paymentMethod: "Bank Transfer",
  });
  assert.equal(validPay.valid, true);
  if (validPay.valid) {
    assert.equal(validPay.normalizedAmount, 500);
  }
});

test("Overdue derivation applies only to unpaid issued invoices past due date", () => {
  assert.equal(getEffectiveInvoiceStatus("Sent", "2026-11-01", "2026-11-22"), "Overdue");
  assert.equal(
    getEffectiveInvoiceStatus("Partially Paid", "2026-11-01", "2026-11-22"),
    "Overdue"
  );
  assert.equal(getEffectiveInvoiceStatus("Draft", "2026-11-01", "2026-11-22"), "Draft");
  assert.equal(
    getEffectiveInvoiceStatus("Cancelled", "2026-11-01", "2026-11-22"),
    "Cancelled"
  );
  assert.equal(getEffectiveInvoiceStatus("Paid", "2026-11-01", "2026-11-22"), "Paid");
});

test("Receipt PDF generates for Completed payments and rejects Reversed payments", () => {
  const doc = buildPaymentReceiptPdf({
    paymentNumber: "PAY-00001",
    paymentDate: "2026-11-22",
    status: "Completed",
    customerName: "Acme Corp",
    customerPhone: "+91 9876543210",
    invoiceNumber: "INV-00001",
    currency: "INR",
    paymentAmount: 500,
    paymentMethod: "UPI",
    referenceNumber: "UTR123456",
    remainingBalance: 250,
    notes: "First installment",
  });
  const pdfOutput = doc.output("arraybuffer");
  assert.ok(pdfOutput.byteLength > 500);

  assert.throws(() => {
    buildPaymentReceiptPdf({
      paymentNumber: "PAY-00002",
      paymentDate: "2026-11-22",
      status: "Reversed",
      customerName: "Acme Corp",
      customerPhone: "+91 9876543210",
      invoiceNumber: "INV-00001",
      currency: "INR",
      paymentAmount: 500,
      paymentMethod: "Cash",
      referenceNumber: null,
      remainingBalance: 750,
      notes: null,
    });
  }, /Completed payment/);
});

test("Quotation & Invoice PDF generation succeeds cleanly", () => {
  const doc = buildBillingPdf({
    type: "invoice",
    documentNumber: "INV-00001",
    status: "Partially Paid",
    issueDate: "2026-11-22",
    secondaryDateLabel: "Due Date",
    secondaryDate: "2026-12-22",
    currency: "INR",
    customerName: "Acme Corp",
    customerPhone: "+91 9876543210",
    items: [
      {
        id: "1",
        description: "Annual Maintenance Contract",
        quantity: 1,
        unit: null,
        unit_price: 1000,
        discount_percent: 0,
        tax_percent: 18,
        line_subtotal: 1000,
        line_discount: 0,
        line_tax: 180,
        line_total: 1180,
        created_at: "2026-11-22T00:00:00Z",
      },
    ],
    subtotal: 1000,
    discountAmount: 0,
    taxAmount: 180,
    total: 1180,
    notes: null,
    terms: null,
  });
  assert.ok(doc.output("arraybuffer").byteLength > 500);
});

test("Receipt balance is the historical balance right after that payment, not the current balance", () => {
  const payments = [
    { id: "p2", payment_number: "PAY-00002", amount: 600, status: "Completed" as const, payment_date: "2026-11-05", created_at: "2026-11-05T10:00:00Z" },
    { id: "p1", payment_number: "PAY-00001", amount: 400, status: "Completed" as const, payment_date: "2026-11-01", created_at: "2026-11-01T10:00:00Z" },
    { id: "p0", payment_number: "PAY-00000", amount: 100, status: "Reversed" as const, payment_date: "2026-10-30", created_at: "2026-10-30T10:00:00Z" },
  ];
  assert.equal(calculateBalanceAfterPayment(1000, payments, "p1"), 600);
  assert.equal(calculateBalanceAfterPayment(1000, payments, "p2"), 0);
  assert.equal(calculateBalanceAfterPayment(1000, payments, "p0"), null);

  // Same-day payments are ordered by created_at
  const sameDay = [
    { id: "b", amount: "0.20", status: "Completed" as const, payment_date: "2026-11-01", created_at: "2026-11-01T12:00:00Z" },
    { id: "a", amount: "0.10", status: "Completed" as const, payment_date: "2026-11-01", created_at: "2026-11-01T09:00:00Z" },
  ];
  assert.equal(calculateBalanceAfterPayment("0.30", sameDay, "a"), 0.2);
  assert.equal(calculateBalanceAfterPayment("0.30", sameDay, "b"), 0);
});

test("Payment KPIs are isolated per currency and never mix INR with USD", () => {
  const metrics = calculatePaymentMetricsByCurrency(
    [
      { id: "i1", currency: "INR", total: 1000, status: "Partially Paid", due_date: "2026-11-01" },
      { id: "i2", currency: "USD", total: 200, status: "Paid", due_date: null },
      { id: "i3", currency: "INR", total: 500, status: "Draft", due_date: null },
      { id: "i4", currency: "USD", total: 50, status: "Sent", due_date: "2026-12-31" },
    ],
    [
      { invoice_id: "i1", amount: 250, status: "Completed" },
      { invoice_id: "i1", amount: 100, status: "Reversed" },
      { invoice_id: "i2", amount: 200, status: "Completed" },
    ],
    "2026-11-20"
  );

  assert.deepEqual(metrics, [
    { currency: "INR", totalReceived: 250, totalOutstanding: 750, paidInvoicesCount: 0, partiallyPaidInvoicesCount: 1, overduePartiallyPaidCount: 1 },
    { currency: "USD", totalReceived: 200, totalOutstanding: 50, paidInvoicesCount: 1, partiallyPaidInvoicesCount: 0, overduePartiallyPaidCount: 0 },
  ]);
});

test("validateBillingDateRange catches inverted date ranges and accepts valid ranges", () => {
  assert.equal(validateBillingDateRange("", ""), null);
  assert.equal(validateBillingDateRange("2026-11-01", ""), null);
  assert.equal(validateBillingDateRange("", "2026-11-30"), null);
  assert.equal(validateBillingDateRange("2026-11-10", "2026-11-10"), null);
  assert.equal(validateBillingDateRange("2026-11-01", "2026-11-30"), null);
  assert.equal(
    validateBillingDateRange("2026-11-30", "2026-11-01"),
    "Start date cannot be later than end date."
  );
});
