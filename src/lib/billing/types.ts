import type { IssuerSnapshot } from "../business-profile/types";

export type QuotationStatus =
  | "Draft"
  | "Sent"
  | "Accepted"
  | "Rejected"
  | "Expired"
  | "Converted";

export type InvoiceStatus =
  | "Draft"
  | "Sent"
  | "Paid"
  | "Partially Paid"
  | "Overdue"
  | "Cancelled";

export type CustomerSummary = {
  id: string;
  name: string;
  phone: string;
  status: "Active" | "Inactive";
};

export type LineItemInput = {
  tempId: string;
  description: string;
  quantity: string;
  unit: string;
  unit_price: string;
  discount_percent: string;
  tax_percent: string;
};

export type CalculatedLineItem = {
  description: string;
  quantity: number;
  unit: string | null;
  unit_price: number;
  discount_percent: number;
  tax_percent: number;
  line_subtotal: number;
  line_discount: number;
  line_tax: number;
  line_total: number;
};

export type DocumentTotals = {
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total: number;
};

export type BillingItemRecord = {
  id: string;
  description: string;
  quantity: number;
  unit: string | null;
  unit_price: number;
  discount_percent: number;
  tax_percent: number;
  line_subtotal: number;
  line_discount: number;
  line_tax: number;
  line_total: number;
  created_at: string;
};

export type QuotationRecord = {
  id: string;
  customer_id: string;
  quote_number: string;
  issue_date: string;
  valid_until: string | null;
  status: QuotationStatus;
  currency: string;
  customer_name: string;
  customer_phone: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total: number;
  notes: string | null;
  terms: string | null;
  issuer_snapshot?: IssuerSnapshot | null;
  created_at: string;
  updated_at: string;
};

export type InvoiceRecord = {
  id: string;
  customer_id: string;
  quotation_id: string | null;
  invoice_number: string;
  issue_date: string;
  due_date: string | null;
  status: InvoiceStatus;
  currency: string;
  customer_name: string;
  customer_phone: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total: number;
  notes: string | null;
  terms: string | null;
  issuer_snapshot?: IssuerSnapshot | null;
  created_at: string;
  updated_at: string;
};

export type ConversionResult = {
  invoice_id: string;
  invoice_number: string;
  already_converted: boolean;
};

export const SUPPORTED_CURRENCIES = ["INR", "USD", "EUR", "GBP", "AUD", "CAD"] as const;

export const PAYMENT_METHODS = [
  "Cash",
  "Bank Transfer",
  "UPI",
  "Card",
  "Cheque",
  "Other",
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type PaymentStatus = "Completed" | "Reversed";

export type PaymentRecord = {
  id: string;
  invoice_id: string;
  payment_number: string;
  amount: number;
  payment_date: string;
  payment_method: PaymentMethod;
  reference_number: string | null;
  notes: string | null;
  status: PaymentStatus;
  reversal_reason: string | null;
  reversed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PaymentWithInvoice = PaymentRecord & {
  invoices?: {
    id: string;
    invoice_number: string;
    customer_name: string;
    customer_phone: string;
    currency: string;
    total: number;
    status: InvoiceStatus;
    issuer_snapshot?: IssuerSnapshot | null;
  } | null;
};

export type InvoicePaymentSummary = {
  invoiceTotal: number;
  totalPaid: number;
  outstandingBalance: number;
  paymentPercentage: number;
};

export type RecordPaymentResult = {
  payment_id: string;
  payment_number: string;
  invoice_id: string;
  invoice_status: InvoiceStatus;
  total_paid: number;
  outstanding_balance: number;
};
