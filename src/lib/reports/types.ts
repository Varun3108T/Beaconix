import type { InvoiceStatus, PaymentMethod, PaymentStatus } from "../billing/types";

export type ReportDatePreset =
  | "today"
  | "this_week"
  | "this_month"
  | "last_month"
  | "this_quarter"
  | "this_year"
  | "all_time"
  | "custom";

export const REPORT_DATE_PRESETS: Array<{ value: ReportDatePreset; label: string }> = [
  { value: "today", label: "Today" },
  { value: "this_week", label: "This week" },
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "this_quarter", label: "This quarter" },
  { value: "this_year", label: "This year" },
  { value: "all_time", label: "All time" },
  { value: "custom", label: "Custom" },
];

export type DateRangeFilter = {
  preset: ReportDatePreset;
  startDate: string | null;
  endDate: string | null;
};

export type AgingBucketKey =
  | "not_yet_due"
  | "days_1_30"
  | "days_31_60"
  | "days_61_90"
  | "days_over_90";

export const AGING_BUCKET_LABELS: Record<AgingBucketKey, string> = {
  not_yet_due: "Not yet due",
  days_1_30: "1–30 days overdue",
  days_31_60: "31–60 days overdue",
  days_61_90: "61–90 days overdue",
  days_over_90: "More than 90 days overdue",
};

export const AGING_BUCKET_ORDER: AgingBucketKey[] = [
  "not_yet_due",
  "days_1_30",
  "days_31_60",
  "days_61_90",
  "days_over_90",
];

export type ReportMeta = {
  start_date: string | null;
  end_date: string | null;
  today: string;
  prev_start_date: string | null;
  prev_end_date: string | null;
  granularity: "day" | "month";
  total_customers: number;
  customers_with_invoices: number;
};

export type RevenueSummaryByCurrency = {
  currency: string;
  total_invoiced: number;
  invoice_count: number;
  total_collected: number;
  outstanding_balance: number;
  overdue_balance: number;
  prev_invoiced: number;
  prev_collected: number;
};

export type RevenueSeriesPoint = {
  currency: string;
  period_key: string;
  invoiced: number;
  collected: number;
};

export type ReceivablesSummaryByCurrency = {
  currency: string;
  total_outstanding: number;
  total_overdue: number;
  current_receivables: number;
  overdue_count: number;
  partially_paid_count: number;
  unpaid_count: number;
  bucket_not_yet_due_amount: number;
  bucket_not_yet_due_count: number;
  bucket_1_30_amount: number;
  bucket_1_30_count: number;
  bucket_31_60_amount: number;
  bucket_31_60_count: number;
  bucket_61_90_amount: number;
  bucket_61_90_count: number;
  bucket_over_90_amount: number;
  bucket_over_90_count: number;
};

export type ReceivableInvoiceRow = {
  id: string;
  invoice_number: string;
  customer_name: string;
  issue_date: string;
  due_date: string | null;
  currency: string;
  total: number;
  amount_paid: number;
  outstanding_amount: number;
  days_overdue: number;
  aging_bucket: AgingBucketKey;
  status: InvoiceStatus;
};

export type PaymentSummaryByCurrency = {
  currency: string;
  total_collected: number;
  transaction_count: number;
  average_payment: number;
  reversed_amount: number;
  reversed_count: number;
};

export type PaymentMethodBreakdown = {
  currency: string;
  payment_method: PaymentMethod;
  transaction_count: number;
  total_amount: number;
};

export type PaymentReportRow = {
  id: string;
  payment_number: string;
  invoice_id: string;
  invoice_number: string;
  customer_name: string;
  payment_date: string;
  payment_method: PaymentMethod;
  currency: string;
  amount: number;
  status: PaymentStatus;
};

export type CustomerPerformanceRow = {
  customer_id: string;
  customer_name: string;
  currency: string;
  invoice_count: number;
  total_invoiced: number;
  total_collected: number;
  outstanding_balance: number;
  average_invoice_value: number;
};

export type FinancialReportPayload = {
  meta: ReportMeta;
  currencies: string[];
  revenue_by_currency: RevenueSummaryByCurrency[];
  revenue_series: RevenueSeriesPoint[];
  receivables_by_currency: ReceivablesSummaryByCurrency[];
  receivables_rows: ReceivableInvoiceRow[];
  payment_summary_by_currency: PaymentSummaryByCurrency[];
  payment_methods: PaymentMethodBreakdown[];
  payment_rows: PaymentReportRow[];
  customer_performance: CustomerPerformanceRow[];
};

export type AgingBucketSummary = {
  key: AgingBucketKey;
  label: string;
  amount: number;
  count: number;
};
