import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateDaysOverdue,
  classifyAgingBucket,
  computeFinancialReportInMemory,
  computePeriodDeltaPercent,
  extractAgingBuckets,
  resolveDatePreset,
  validateDateRange,
  type ReportInvoiceInput,
  type ReportPaymentInput,
} from "../src/lib/reports/calculations";
import {
  buildAgingSummaryCsv,
  buildCustomerPerformanceCsv,
  buildPaymentsCsv,
  buildReceivablesCsv,
  buildRevenueSummaryCsv,
  makeReportFilename,
  sanitizeCsvCell,
} from "../src/lib/reports/csv";
import {
  buildCustomerPerformancePdfDoc,
  buildFinancialSummaryPdfDoc,
  buildPaymentAnalyticsPdfDoc,
  buildReceivablesAgingPdfDoc,
} from "../src/lib/reports/pdf";

const TODAY = "2026-11-22";

const BASE_INVOICES: ReportInvoiceInput[] = [
  // Draft invoice -> must be excluded from invoiced & receivables
  {
    id: "inv-draft",
    invoice_number: "INV-0001",
    customer_id: "cust-a",
    customer_name: "Acme Corp",
    issue_date: "2026-11-05",
    due_date: "2026-11-10",
    status: "Draft",
    currency: "INR",
    total: 5000,
  },
  // Cancelled invoice -> must be excluded from invoiced & receivables
  {
    id: "inv-cancel",
    invoice_number: "INV-0002",
    customer_id: "cust-a",
    customer_name: "Acme Corp",
    issue_date: "2026-11-06",
    due_date: "2026-11-10",
    status: "Cancelled",
    currency: "INR",
    total: 7500,
  },
  // Fully paid invoice in current month
  {
    id: "inv-paid",
    invoice_number: "INV-0003",
    customer_id: "cust-a",
    customer_name: "Acme Corp",
    issue_date: "2026-11-02",
    due_date: "2026-11-15",
    status: "Paid",
    currency: "INR",
    total: 1200.55,
  },
  // Partially paid, not yet due
  {
    id: "inv-partial",
    invoice_number: "INV-0004",
    customer_id: "cust-b",
    customer_name: "Beta Studios",
    issue_date: "2026-11-10",
    due_date: "2026-11-30",
    status: "Partially Paid",
    currency: "INR",
    total: 1000.1,
  },
  // 1-30 days overdue (12 days overdue on 2026-11-22)
  {
    id: "inv-ov-15",
    invoice_number: "INV-0005",
    customer_id: "cust-b",
    customer_name: "Beta Studios",
    issue_date: "2026-10-20",
    due_date: "2026-11-10",
    status: "Sent",
    currency: "INR",
    total: 800,
  },
  // 31-60 days overdue (45 days overdue)
  {
    id: "inv-ov-45",
    invoice_number: "INV-0006",
    customer_id: "cust-c",
    customer_name: "Gamma Logistics",
    issue_date: "2026-09-20",
    due_date: "2026-10-08",
    status: "Overdue",
    currency: "INR",
    total: 1500,
  },
  // 61-90 days overdue (75 days overdue)
  {
    id: "inv-ov-75",
    invoice_number: "INV-0007",
    customer_id: "cust-c",
    customer_name: "Gamma Logistics",
    issue_date: "2026-08-20",
    due_date: "2026-09-08",
    status: "Overdue",
    currency: "INR",
    total: 2000,
  },
  // > 90 days overdue (110 days overdue)
  {
    id: "inv-ov-110",
    invoice_number: "INV-0008",
    customer_id: "cust-c",
    customer_name: "Gamma Logistics",
    issue_date: "2026-07-15",
    due_date: "2026-08-04",
    status: "Overdue",
    currency: "INR",
    total: 3000,
  },
  // Multi-currency USD invoice -> must NEVER be mixed into INR totals
  {
    id: "inv-usd",
    invoice_number: "INV-0009",
    customer_id: "cust-d",
    customer_name: "Delta Global",
    issue_date: "2026-11-12",
    due_date: "2026-12-12",
    status: "Sent",
    currency: "USD",
    total: 500,
  },
];

const BASE_PAYMENTS: ReportPaymentInput[] = [
  {
    id: "pay-1",
    payment_number: "PAY-0001",
    invoice_id: "inv-paid",
    payment_date: "2026-11-04",
    payment_method: "UPI",
    amount: 700.25,
    status: "Completed",
  },
  {
    id: "pay-2",
    payment_number: "PAY-0002",
    invoice_id: "inv-paid",
    payment_date: "2026-11-08",
    payment_method: "Bank Transfer",
    amount: 500.3,
    status: "Completed",
  },
  {
    id: "pay-3",
    payment_number: "PAY-0003",
    invoice_id: "inv-partial",
    payment_date: "2026-11-12",
    payment_method: "Cash",
    amount: 400.05,
    status: "Completed",
  },
  // Reversed payment -> must NOT count toward collected revenue or reduce outstanding balance
  {
    id: "pay-rev",
    payment_number: "PAY-0004",
    invoice_id: "inv-partial",
    payment_date: "2026-11-13",
    payment_method: "Card",
    amount: 300,
    status: "Reversed",
  },
  // USD payment
  {
    id: "pay-usd",
    payment_number: "PAY-0005",
    invoice_id: "inv-usd",
    payment_date: "2026-11-15",
    payment_method: "Bank Transfer",
    amount: 200,
    status: "Completed",
  },
];

test("1. Revenue summary excludes Draft and Cancelled invoices and keeps decimal precision", () => {
  const report = computeFinancialReportInMemory({
    invoices: BASE_INVOICES,
    payments: BASE_PAYMENTS,
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    todayStr: TODAY,
  });

  const inr = report.revenueByCurrency["INR"];
  assert.equal(inr.invoice_count, 2); // inv-paid + inv-partial
  assert.equal(inr.total_invoiced, 2200.65); // 1200.55 + 1000.10
  assert.equal(inr.total_collected, 1600.6); // 700.25 + 500.30 + 400.05 (pay-rev excluded)
});

test("2. Reversed payments are excluded from collections and tracked separately for audit", () => {
  const report = computeFinancialReportInMemory({
    invoices: BASE_INVOICES,
    payments: BASE_PAYMENTS,
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    todayStr: TODAY,
  });

  const payInr = report.paymentSummaryByCurrency["INR"];
  assert.equal(payInr.total_collected, 1600.6);
  assert.equal(payInr.transaction_count, 3);
  assert.equal(payInr.average_payment, 533.53);
  assert.equal(payInr.reversed_amount, 300);
  assert.equal(payInr.reversed_count, 1);

  // Payment methods breakdown must exclude the reversed Card payment
  const inrMethods = report.paymentMethods.filter((m) => m.currency === "INR");
  assert.equal(inrMethods.some((m) => m.payment_method === "Card"), false);
});

test("3. Receivables and 5 mutually exclusive aging buckets are exact", () => {
  const report = computeFinancialReportInMemory({
    invoices: BASE_INVOICES,
    payments: BASE_PAYMENTS,
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    todayStr: TODAY,
  });

  const rec = report.receivablesByCurrency["INR"];
  // Open INR balances:
  // inv-partial: 1000.10 - 400.05 = 600.05 (not_yet_due)
  // inv-ov-15: 800 (1-30)
  // inv-ov-45: 1500 (31-60)
  // inv-ov-75: 2000 (61-90)
  // inv-ov-110: 3000 (>90)
  assert.equal(rec.bucket_not_yet_due_amount, 600.05);
  assert.equal(rec.bucket_not_yet_due_count, 1);
  assert.equal(rec.bucket_1_30_amount, 800);
  assert.equal(rec.bucket_1_30_count, 1);
  assert.equal(rec.bucket_31_60_amount, 1500);
  assert.equal(rec.bucket_31_60_count, 1);
  assert.equal(rec.bucket_61_90_amount, 2000);
  assert.equal(rec.bucket_61_90_count, 1);
  assert.equal(rec.bucket_over_90_amount, 3000);
  assert.equal(rec.bucket_over_90_count, 1);

  assert.equal(rec.current_receivables, 600.05);
  assert.equal(rec.total_overdue, 7300);
  assert.equal(rec.total_outstanding, 7900.05);
  assert.equal(rec.overdue_count, 4);
  assert.equal(rec.partially_paid_count, 1);
  assert.equal(rec.unpaid_count, 4);
});

test("4. Aging boundary days map to mutually exclusive buckets", () => {
  assert.equal(calculateDaysOverdue("2026-11-22", TODAY), 0);
  assert.equal(calculateDaysOverdue("2026-11-23", TODAY), 0);
  assert.equal(calculateDaysOverdue("2026-11-21", TODAY), 1);
  assert.equal(classifyAgingBucket(0), "not_yet_due");
  assert.equal(classifyAgingBucket(1), "days_1_30");
  assert.equal(classifyAgingBucket(30), "days_1_30");
  assert.equal(classifyAgingBucket(31), "days_31_60");
  assert.equal(classifyAgingBucket(60), "days_31_60");
  assert.equal(classifyAgingBucket(61), "days_61_90");
  assert.equal(classifyAgingBucket(90), "days_61_90");
  assert.equal(classifyAgingBucket(91), "days_over_90");
});

test("5. Multi-currency isolation never mixes INR and USD totals", () => {
  const report = computeFinancialReportInMemory({
    invoices: BASE_INVOICES,
    payments: BASE_PAYMENTS,
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    todayStr: TODAY,
  });

  assert.deepEqual(report.currencies, ["INR", "USD"]);
  assert.equal(report.revenueByCurrency["USD"].total_invoiced, 500);
  assert.equal(report.revenueByCurrency["USD"].total_collected, 200);
  assert.equal(report.receivablesByCurrency["USD"].total_outstanding, 300);
});

test("6. Customer performance calculates invoiced, collected, outstanding, and average invoice value", () => {
  const report = computeFinancialReportInMemory({
    invoices: BASE_INVOICES,
    payments: BASE_PAYMENTS,
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    todayStr: TODAY,
  });

  const acme = report.customerPerformance.find(
    (c) => c.customer_id === "cust-a" && c.currency === "INR"
  );
  assert.ok(acme);
  assert.equal(acme.invoice_count, 1);
  assert.equal(acme.total_invoiced, 1200.55);
  assert.equal(acme.total_collected, 1200.55);
  assert.equal(acme.outstanding_balance, 0);
  assert.equal(acme.average_invoice_value, 1200.55);

  const beta = report.customerPerformance.find(
    (c) => c.customer_id === "cust-b" && c.currency === "INR"
  );
  assert.ok(beta);
  assert.equal(beta.total_invoiced, 1000.1);
  assert.equal(beta.total_collected, 400.05);
  assert.equal(beta.outstanding_balance, 1400.05); // 600.05 + 800
});

test("7. Empty dataset returns safe zero values with no NaN or division errors", () => {
  const report = computeFinancialReportInMemory({
    invoices: [],
    payments: [],
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    todayStr: TODAY,
  });

  assert.deepEqual(report.currencies, []);
  assert.deepEqual(report.receivablesRows, []);
  assert.deepEqual(report.paymentRows, []);
  assert.deepEqual(report.customerPerformance, []);
  assert.equal(computePeriodDeltaPercent(100, 0), null);
  assert.equal(computePeriodDeltaPercent(150, 100), 50);
});

test("8. Date presets and range validation behave deterministically", () => {
  assert.deepEqual(resolveDatePreset("today", "2026-11-22"), {
    startDate: "2026-11-22",
    endDate: "2026-11-22",
  });
  // 2026-11-22 is a Sunday -> ISO week is Mon 2026-11-16 to Sun 2026-11-22
  assert.deepEqual(resolveDatePreset("this_week", "2026-11-22"), {
    startDate: "2026-11-16",
    endDate: "2026-11-22",
  });
  assert.deepEqual(resolveDatePreset("this_month", "2026-11-22"), {
    startDate: "2026-11-01",
    endDate: "2026-11-30",
  });
  assert.deepEqual(resolveDatePreset("last_month", "2026-11-22"), {
    startDate: "2026-10-01",
    endDate: "2026-10-31",
  });
  assert.deepEqual(resolveDatePreset("this_quarter", "2026-11-22"), {
    startDate: "2026-10-01",
    endDate: "2026-12-31",
  });
  assert.deepEqual(resolveDatePreset("this_year", "2026-11-22"), {
    startDate: "2026-01-01",
    endDate: "2026-12-31",
  });
  assert.deepEqual(resolveDatePreset("all_time", "2026-11-22"), {
    startDate: null,
    endDate: null,
  });

  assert.equal(validateDateRange("2026-11-01", "2026-11-30").valid, true);
  assert.equal(validateDateRange(null, null).valid, true);
  assert.equal(validateDateRange("2026-11-30", "2026-11-01").valid, false);
  assert.equal(validateDateRange("2026-02-30", "2026-03-01").valid, false);
});

test("9. CSV sanitization neutralizes spreadsheet formula injection and escapes RFC-4180 characters", () => {
  assert.equal(sanitizeCsvCell("=SUM(A1:A5)"), "'=SUM(A1:A5)");
  assert.equal(sanitizeCsvCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
  assert.equal(sanitizeCsvCell("-10+2"), "'-10+2");
  assert.equal(sanitizeCsvCell("@HYPERLINK(\"http://evil\")"), "\"'@HYPERLINK(\"\"http://evil\"\")\"");
  assert.equal(sanitizeCsvCell("Acme, \"LLC\""), "\"Acme, \"\"LLC\"\"\"");
  assert.equal(sanitizeCsvCell(123.45), "123.45");

  const csv = buildCustomerPerformanceCsv([
    {
      customer_id: "c1",
      customer_name: "=CMD()",
      currency: "INR",
      invoice_count: 1,
      total_invoiced: 100,
      total_collected: 50,
      outstanding_balance: 50,
      average_invoice_value: 100,
    },
  ]);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes("'=CMD(),INR,1,100.00,50.00,50.00,100.00"));
  assert.equal(
    makeReportFilename("revenue-summary", "INR", "2026-11-01", "2026-11-30", "csv"),
    "beaconix-revenue-summary-inr-2026-11-01_to_2026-11-30.csv"
  );
});

test("10. All 5 CSV builders and 4 PDF generators execute cleanly without errors", () => {
  const report = computeFinancialReportInMemory({
    invoices: BASE_INVOICES,
    payments: BASE_PAYMENTS,
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    todayStr: TODAY,
  });
  const buckets = extractAgingBuckets(report.receivablesByCurrency["INR"]);

  const revCsv = buildRevenueSummaryCsv({
    summary: report.revenueByCurrency["INR"],
    series: [{ currency: "INR", period_key: "2026-11", invoiced: 2200.65, collected: 1600.6 }],
    currency: "INR",
  });
  const recCsv = buildReceivablesCsv(report.receivablesRows);
  const agingCsv = buildAgingSummaryCsv(buckets, "INR");
  const payCsv = buildPaymentsCsv(report.paymentRows);
  const custCsv = buildCustomerPerformanceCsv(report.customerPerformance);

  assert.ok(revCsv.includes("2200.65"));
  assert.ok(recCsv.includes("INV-0004"));
  assert.ok(agingCsv.includes("Not yet due"));
  assert.ok(payCsv.includes("PAY-0001"));
  assert.ok(custCsv.includes("Acme Corp"));

  const pdf1 = buildFinancialSummaryPdfDoc({
    summary: report.revenueByCurrency["INR"],
    series: [{ currency: "INR", period_key: "2026-11", invoiced: 2200.65, collected: 1600.6 }],
    currency: "INR",
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    todayStr: TODAY,
  });
  const pdf2 = buildReceivablesAgingPdfDoc({
    summary: report.receivablesByCurrency["INR"],
    buckets,
    rows: report.receivablesRows,
    currency: "INR",
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    todayStr: TODAY,
  });
  const pdf3 = buildPaymentAnalyticsPdfDoc({
    summary: report.paymentSummaryByCurrency["INR"],
    methods: report.paymentMethods.filter((m) => m.currency === "INR"),
    rows: report.paymentRows.filter((p) => p.currency === "INR"),
    currency: "INR",
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    todayStr: TODAY,
  });
  const pdf4 = buildCustomerPerformancePdfDoc({
    rows: report.customerPerformance.filter((c) => c.currency === "INR"),
    currency: "INR",
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    todayStr: TODAY,
  });

  assert.ok(pdf1.output("arraybuffer").byteLength > 500);
  assert.ok(pdf2.output("arraybuffer").byteLength > 500);
  assert.ok(pdf3.output("arraybuffer").byteLength > 500);
  assert.ok(pdf4.output("arraybuffer").byteLength > 500);
});
