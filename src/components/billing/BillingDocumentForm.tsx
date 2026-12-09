"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import CustomerCombobox from "@/components/CustomerCombobox";
import AiQuotationDraftBox from "@/components/ai/AiQuotationDraftBox";
import { InteractiveHoverButton } from "@/components/ui/interactive-hover-button";
import {
  addDaysLocalDateString,
  calculateDocumentTotals,
  calculateLineAmounts,
  formatCurrency,
  getTodayLocalDateString,
  validateAndPrepareItems,
} from "@/lib/billing/calculations";
import {
  SUPPORTED_CURRENCIES,
  type BillingItemRecord,
  type CustomerSummary,
  type LineItemInput,
} from "@/lib/billing/types";
import {
  DEFAULT_BILLING_CURRENCY,
  DEFAULT_BILLING_TERMS,
  loadBusinessBillingDefaults,
  resolveBillingDocumentDefaults,
  type BusinessProfileServiceClient,
} from "@/lib/business-profile/service";

type BillingDocumentFormProps = {
  type: "quotation" | "invoice";
  documentId?: string;
  initialData?: {
    documentNumber: string;
    customerId: string;
    issueDate: string;
    secondaryDate: string;
    currency: string;
    notes: string;
    terms: string;
    items: BillingItemRecord[];
  };
};

function createEmptyItem(): LineItemInput {
  return {
    tempId: crypto.randomUUID(),
    description: "",
    quantity: "1",
    unit: "",
    unit_price: "0",
    discount_percent: "0",
    tax_percent: "0",
  };
}

export default function BillingDocumentForm({
  type,
  documentId,
  initialData,
}: BillingDocumentFormProps) {
  const router = useRouter();
  const isEdit = Boolean(documentId);
  const label = type === "quotation" ? "Quotation" : "Invoice";
  const secondaryDateLabel = type === "quotation" ? "Valid Until" : "Due Date";
  const listPath = type === "quotation" ? "/quotations" : "/invoices";

  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(true);
  const [customerLoadError, setCustomerLoadError] = useState<string | null>(null);

  const [customerId, setCustomerId] = useState(initialData?.customerId ?? "");
  const [issueDate, setIssueDate] = useState(
    initialData?.issueDate ?? getTodayLocalDateString()
  );
  const [secondaryDate, setSecondaryDate] = useState(
    initialData?.secondaryDate ?? addDaysLocalDateString(type === "quotation" ? 14 : 30)
  );
  const [currency, setCurrency] = useState(
    initialData?.currency ?? DEFAULT_BILLING_CURRENCY
  );
  const [notes, setNotes] = useState(initialData?.notes ?? "");
  const [terms, setTerms] = useState(
    initialData?.terms ?? DEFAULT_BILLING_TERMS
  );
  const [items, setItems] = useState<LineItemInput[]>(() =>
    initialData?.items?.length
      ? initialData.items.map((item) => ({
          tempId: item.id,
          description: item.description,
          quantity: String(item.quantity),
          unit: item.unit ?? "",
          unit_price: String(item.unit_price),
          discount_percent: String(item.discount_percent),
          tax_percent: String(item.tax_percent),
        }))
      : [createEmptyItem()]
  );

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const currencyTouchedRef = useRef(false);
  const termsTouchedRef = useRef(false);
  const defaultsAppliedRef = useRef(isEdit);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    const loadCustomers = async () => {
      setIsLoadingCustomers(true);
      setCustomerLoadError(null);
      try {
        const custRes = await supabase
          .from("customers")
          .select("id, name, phone, status")
          .order("name", { ascending: true });

        if (!active) return;

        if (custRes.error) {
          setCustomerLoadError("Failed to load customers: " + custRes.error.message);
        } else if (custRes.data) {
          setCustomers(custRes.data as CustomerSummary[]);
        }
      } catch {
        if (active) {
          setCustomerLoadError("Unexpected error loading customers.");
        }
      } finally {
        if (active) {
          setIsLoadingCustomers(false);
        }
      }
    };

    const loadDefaults = async () => {
      if (isEdit || defaultsAppliedRef.current) return;
      try {
        const {
          data: { user },
          error: authErr,
        } = await supabase.auth.getUser();

        if (!active || authErr || !user || defaultsAppliedRef.current) return;

        const defaultsRes = await loadBusinessBillingDefaults(
          supabase as unknown as Pick<BusinessProfileServiceClient, "from">,
          user.id
        );

        if (!active || defaultsAppliedRef.current) return;

        if (defaultsRes.ok) {
          const resolved = resolveBillingDocumentDefaults({
            isEdit,
            defaultsApplied: defaultsAppliedRef.current,
            currentCurrency: DEFAULT_BILLING_CURRENCY,
            currentTerms: DEFAULT_BILLING_TERMS,
            currencyTouched: currencyTouchedRef.current,
            termsTouched: termsTouchedRef.current,
            profileDefaults: defaultsRes.defaults,
          });

          defaultsAppliedRef.current = resolved.applied;

          if (!currencyTouchedRef.current && resolved.currency !== DEFAULT_BILLING_CURRENCY) {
            setCurrency(resolved.currency);
          }
          if (!termsTouchedRef.current && resolved.terms !== DEFAULT_BILLING_TERMS) {
            setTerms(resolved.terms);
          }
        }
      } catch {
        // Non-blocking: preserve existing application defaults if profile loading fails
      }
    };

    void loadCustomers();
    void loadDefaults();

    return () => {
      active = false;
    };
  }, [isEdit]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId]
  );

  const totals = useMemo(() => calculateDocumentTotals(items), [items]);

  const updateItem = (tempId: string, field: keyof LineItemInput, value: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.tempId === tempId ? { ...item, [field]: value } : item
      )
    );
  };

  const addItem = () => {
    setItems((prev) => [...prev, createEmptyItem()]);
  };

  const removeItem = (tempId: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((item) => item.tempId !== tempId));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!customerId) {
      setErrorMessage("Please select a customer.");
      return;
    }

    if (!issueDate) {
      setErrorMessage("Issue date is required.");
      return;
    }

    if (secondaryDate && secondaryDate < issueDate) {
      setErrorMessage(`${secondaryDateLabel} cannot be earlier than Issue Date.`);
      return;
    }

    const validation = validateAndPrepareItems(items);
    if (!validation.valid) {
      setErrorMessage(validation.error);
      return;
    }

    setIsSaving(true);
    try {
      const supabase = createClient();

      if (!documentId) {
        // Atomic server-side creation RPC (generates document number + recalculates totals)
        const payloadItems = validation.items.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unit: item.unit,
          unit_price: item.unit_price,
          discount_percent: item.discount_percent,
          tax_percent: item.tax_percent,
        }));

        const rpcName = type === "quotation" ? "create_quotation" : "create_invoice";
        const rpcParams =
          type === "quotation"
            ? {
                p_customer_id: customerId,
                p_issue_date: issueDate,
                p_valid_until: secondaryDate || null,
                p_currency: currency,
                p_notes: notes.trim() || null,
                p_terms: terms.trim() || null,
                p_items: payloadItems,
              }
            : {
                p_customer_id: customerId,
                p_issue_date: issueDate,
                p_due_date: secondaryDate || null,
                p_currency: currency,
                p_notes: notes.trim() || null,
                p_terms: terms.trim() || null,
                p_items: payloadItems,
              };

        const { data: savedId, error } = await supabase.rpc(rpcName, rpcParams);
        if (error) {
          setErrorMessage(error.message || `Failed to save ${label.toLowerCase()}.`);
          setIsSaving(false);
          return;
        }

        router.push(`${listPath}/${savedId}`);
        router.refresh();
        return;
      }

      // Edit existing Draft document + authoritative server-side totals recalculation
      const customer = customers.find((c) => c.id === customerId);
      if (!customer) {
        setErrorMessage("Selected customer not found.");
        setIsSaving(false);
        return;
      }

      const parentTable = type === "quotation" ? "quotations" : "invoices";
      const itemsTable = type === "quotation" ? "quotation_items" : "invoice_items";
      const fkColumn = type === "quotation" ? "quotation_id" : "invoice_id";

      const headerUpdate =
        type === "quotation"
          ? {
              customer_id: customer.id,
              customer_name: customer.name,
              customer_phone: customer.phone,
              issue_date: issueDate,
              valid_until: secondaryDate || null,
              currency,
              notes: notes.trim() || null,
              terms: terms.trim() || null,
            }
          : {
              customer_id: customer.id,
              customer_name: customer.name,
              customer_phone: customer.phone,
              issue_date: issueDate,
              due_date: secondaryDate || null,
              currency,
              notes: notes.trim() || null,
              terms: terms.trim() || null,
            };

      // Snapshot existing line items before replacement so we can restore them if insert fails
      const { data: previousItems, error: snapshotErr } = await supabase
        .from(itemsTable)
        .select(
          "description, quantity, unit, unit_price, discount_percent, tax_percent, line_subtotal, line_discount, line_tax, line_total"
        )
        .eq(fkColumn, documentId)
        .order("created_at", { ascending: true });

      if (snapshotErr) {
        setErrorMessage(snapshotErr.message || "Failed to read existing line items.");
        setIsSaving(false);
        return;
      }

      const { error: headerErr } = await supabase
        .from(parentTable)
        .update(headerUpdate)
        .eq("id", documentId)
        .eq("status", "Draft");

      if (headerErr) {
        setErrorMessage(headerErr.message || `Failed to update draft ${label.toLowerCase()}.`);
        setIsSaving(false);
        return;
      }

      const { error: delItemsErr } = await supabase
        .from(itemsTable)
        .delete()
        .eq(fkColumn, documentId);

      if (delItemsErr) {
        setErrorMessage(delItemsErr.message || "Failed to update line items.");
        setIsSaving(false);
        return;
      }

      const rowsToInsert = validation.items.map((item) => ({
        [fkColumn]: documentId,
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
        unit_price: item.unit_price,
        discount_percent: item.discount_percent,
        tax_percent: item.tax_percent,
        line_subtotal: item.line_subtotal,
        line_discount: item.line_discount,
        line_tax: item.line_tax,
        line_total: item.line_total,
      }));

      const { error: insItemsErr } = await supabase
        .from(itemsTable)
        .insert(rowsToInsert);

      if (insItemsErr) {
        if (previousItems && previousItems.length > 0) {
          const rollbackRows = previousItems.map((prev) => ({
            [fkColumn]: documentId,
            ...prev,
          }));
          await supabase.from(itemsTable).insert(rollbackRows);
        }
        setErrorMessage(insItemsErr.message || "Failed to save line items. Previous items were preserved.");
        setIsSaving(false);
        return;
      }

      // Authoritative server-side recalculation of all line and document totals
      const recalcRpc =
        type === "quotation"
          ? "recalculate_quotation_totals"
          : "recalculate_invoice_totals";
      const recalcParam =
        type === "quotation"
          ? { p_quotation_id: documentId }
          : { p_invoice_id: documentId };

      const { error: recalcErr } = await supabase.rpc(recalcRpc, recalcParam);
      if (recalcErr) {
        setErrorMessage(recalcErr.message || "Failed to recalculate totals.");
        setIsSaving(false);
        return;
      }

      router.push(`${listPath}/${documentId}`);
      router.refresh();
    } catch {
      setErrorMessage("An unexpected error occurred while saving. Please try again.");
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
        >
          {errorMessage}
        </div>
      )}

      {type === "quotation" && !isEdit && (
        <AiQuotationDraftBox
          currency={currency}
          disabled={isSaving}
          onApplyDraft={(draft) => {
            setItems(
              draft.items.map((item) => ({
                tempId: crypto.randomUUID(),
                description: item.description,
                quantity: String(item.quantity),
                unit: item.unit,
                unit_price: String(item.unit_price),
                discount_percent: String(item.discount_percent),
                tax_percent: String(item.tax_percent),
              }))
            );
            if (draft.notes) {
              setNotes(draft.notes);
            }
            if (draft.suggestedValidDays) {
              setSecondaryDate(addDaysLocalDateString(draft.suggestedValidDays));
            }
          }}
        />
      )}

      {/* Header Details Card */}
      <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
        <h2 className="mb-4 text-lg font-semibold text-black dark:text-white">
          {isEdit
            ? `Edit Draft ${label} (${initialData?.documentNumber})`
            : `${label} Details`}
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Customer Selector */}
          <div className="sm:col-span-2">
            <label
              htmlFor="billing-customer"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Customer *
            </label>
            {isLoadingCustomers ? (
              <div className="h-10 animate-pulse rounded-lg bg-zinc-200 dark:bg-neutral-900" />
            ) : customerLoadError ? (
              <p className="text-sm text-red-600 dark:text-red-400">{customerLoadError}</p>
            ) : customers.length === 0 ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
                No customers found.{" "}
                <Link href="/" className="font-semibold underline">
                  Add a customer on the Dashboard first.
                </Link>
              </div>
            ) : (
              <CustomerCombobox
                id="billing-customer"
                customers={customers}
                value={customerId}
                disabled={isSaving}
                onChange={setCustomerId}
                placeholder="Search customer by name or phone..."
              />
            )}

            {selectedCustomer && (
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                Snapshot: <strong className="text-zinc-700 dark:text-slate-200">{selectedCustomer.name}</strong> • {selectedCustomer.phone}
              </p>
            )}
          </div>

          {/* Issue Date */}
          <div>
            <label
              htmlFor="billing-issue-date"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Issue Date *
            </label>
            <input
              id="billing-issue-date"
              type="date"
              value={issueDate}
              disabled={isSaving}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white focus:ring-2 focus:ring-black/10 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:[color-scheme:dark]"
            />
          </div>

          {/* Valid Until / Due Date */}
          <div>
            <label
              htmlFor="billing-secondary-date"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              {secondaryDateLabel}
            </label>
            <input
              id="billing-secondary-date"
              type="date"
              value={secondaryDate}
              disabled={isSaving}
              onChange={(e) => setSecondaryDate(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white focus:ring-2 focus:ring-black/10 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:[color-scheme:dark]"
            />
          </div>

          {/* Currency */}
          <div>
            <label
              htmlFor="billing-currency"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Currency
            </label>
            <select
              id="billing-currency"
              value={currency}
              disabled={isSaving}
              onChange={(e) => {
                currencyTouchedRef.current = true;
                setCurrency(e.target.value);
              }}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
            >
              {SUPPORTED_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Line Items Card */}
      <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-black dark:text-white">
              Line Items
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              All amounts are calculated using exact decimal arithmetic and recalculated authoritatively on save.
            </p>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={addItem}
            className="rounded-lg bg-zinc-100 px-3 py-2 text-sm font-semibold text-black hover:bg-zinc-200 disabled:opacity-60 dark:bg-neutral-900 dark:text-zinc-100 dark:hover:bg-neutral-800"
          >
            + Add Line Item
          </button>
        </div>

        <div className="space-y-4">
          {items.map((item, index) => {
            const calc = calculateLineAmounts({
              quantity: item.quantity,
              unit_price: item.unit_price,
              discount_percent: item.discount_percent,
              tax_percent: item.tax_percent,
            });

            return (
              <div
                key={item.tempId}
                className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-4 dark:border-neutral-800 dark:bg-[#121212]"
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Item #{index + 1}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => removeItem(item.tempId)}
                      className="text-xs font-medium text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-300"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-slate-300">
                      Description *
                    </label>
                    <input
                      type="text"
                      placeholder="Service or product description"
                      value={item.description}
                      disabled={isSaving}
                      onChange={(e) => updateItem(item.tempId, "description", e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-slate-300">
                      Qty *
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.001"
                      value={item.quantity}
                      disabled={isSaving}
                      onChange={(e) => updateItem(item.tempId, "quantity", e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-slate-300">
                      Unit Price *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={item.unit_price}
                      disabled={isSaving}
                      onChange={(e) => updateItem(item.tempId, "unit_price", e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-slate-300">
                      Disc %
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max="100"
                      value={item.discount_percent}
                      disabled={isSaving}
                      onChange={(e) => updateItem(item.tempId, "discount_percent", e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-slate-300">
                      Tax %
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max="100"
                      value={item.tax_percent}
                      disabled={isSaving}
                      onChange={(e) => updateItem(item.tempId, "tax_percent", e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-black dark:focus:border-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Live Line Breakdown */}
                <div className="mt-3 flex flex-wrap items-center justify-end gap-x-5 gap-y-1 border-t border-zinc-200/80 pt-2.5 text-xs text-zinc-600 dark:border-neutral-800 dark:text-zinc-400">
                  <span>Subtotal: {formatCurrency(calc.lineSubtotal.toNumber(), currency)}</span>
                  <span>Discount: -{formatCurrency(calc.lineDiscount.toNumber(), currency)}</span>
                  <span>Tax: +{formatCurrency(calc.lineTax.toNumber(), currency)}</span>
                  <span className="font-bold text-black dark:text-white">
                    Line Total: {formatCurrency(calc.lineTotal.toNumber(), currency)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Summary Totals */}
        <div className="mt-6 flex justify-end">
          <div className="w-full max-w-sm space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-neutral-800 dark:bg-[#080808]">
            <div className="flex justify-between text-zinc-600 dark:text-slate-300">
              <span>Subtotal</span>
              <span>{formatCurrency(totals.subtotal, currency)}</span>
            </div>
            <div className="flex justify-between text-zinc-600 dark:text-slate-300">
              <span>Discount</span>
              <span>- {formatCurrency(totals.discount_amount, currency)}</span>
            </div>
            <div className="flex justify-between text-zinc-600 dark:text-slate-300">
              <span>Tax</span>
              <span>+ {formatCurrency(totals.tax_amount, currency)}</span>
            </div>
            <div className="flex justify-between border-t border-zinc-200 pt-2 text-base font-bold text-black dark:border-neutral-800 dark:text-white">
              <span>Grand Total</span>
              <span>{formatCurrency(totals.total, currency)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Notes & Terms Card */}
      <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="billing-notes"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Notes
            </label>
            <textarea
              id="billing-notes"
              rows={3}
              placeholder="Optional notes visible to the customer..."
              value={notes}
              disabled={isSaving}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
            />
          </div>
          <div>
            <label
              htmlFor="billing-terms"
              className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Terms & Conditions
            </label>
            <textarea
              id="billing-terms"
              rows={3}
              placeholder="Optional payment or service terms..."
              value={terms}
              disabled={isSaving}
              onChange={(e) => {
                termsTouchedRef.current = true;
                setTerms(e.target.value);
              }}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href={documentId ? `${listPath}/${documentId}` : listPath}
          className="rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:bg-neutral-800"
        >
          Cancel
        </Link>
        <InteractiveHoverButton
          type="submit"
          disabled={isSaving || customers.length === 0}
          text={
            isSaving
              ? "Saving..."
              : isEdit
              ? `Save Draft ${label}`
              : `Create Draft ${label}`
          }
          className="px-6 py-2.5 text-sm"
        />
      </div>
    </form>
  );
}
