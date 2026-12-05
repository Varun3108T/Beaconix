"use client";

import type { ReportDatePreset } from "@/lib/reports/types";
import { REPORT_DATE_PRESETS } from "@/lib/reports/types";

type ReportFiltersBarProps = {
  preset: ReportDatePreset;
  startDate: string;
  endDate: string;
  dateError: string | null;
  currencies: string[];
  selectedCurrency: string;
  onPresetChange: (preset: ReportDatePreset) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onCurrencyChange: (currency: string) => void;
  onReset: () => void;
};

export function ReportFiltersBar({
  preset,
  startDate,
  endDate,
  dateError,
  currencies,
  selectedCurrency,
  onPresetChange,
  onStartDateChange,
  onEndDateChange,
  onCurrencyChange,
  onReset,
}: ReportFiltersBarProps) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-[#080808]">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        {/* Preset buttons */}
        <div className="space-y-1.5">
          <div className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Date Range Preset
          </div>
          <div className="flex flex-wrap gap-1.5">
            {REPORT_DATE_PRESETS.map((item) => {
              const isActive = preset === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => onPresetChange(item.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-black text-white shadow-sm dark:bg-white dark:text-black"
                      : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom date inputs + Currency selector + Reset */}
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="report-start-date"
              className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              Start date
            </label>
            <input
              id="report-start-date"
              type="date"
              value={startDate}
              onChange={(e) => onStartDateChange(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="report-end-date"
              className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              End date
            </label>
            <input
              id="report-end-date"
              type="date"
              value={endDate}
              onChange={(e) => onEndDateChange(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          {currencies.length > 0 && (
            <div className="flex flex-col gap-1">
              <label
                htmlFor="report-currency"
                className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
              >
                Currency
              </label>
              <select
                id="report-currency"
                value={selectedCurrency}
                onChange={(e) => onCurrencyChange(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm font-medium text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {currencies.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={onReset}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Reset Filters
          </button>
        </div>
      </div>

      {dateError && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
        >
          {dateError}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
        <span>
          <strong>Operational billing analytics:</strong> Invoiced figures filter by{" "}
          <code className="rounded bg-zinc-100 px-1 py-0.5 dark:bg-zinc-800">issue_date</code>,
          collections by{" "}
          <code className="rounded bg-zinc-100 px-1 py-0.5 dark:bg-zinc-800">payment_date</code>,
          and receivables aging reflects current open balances as of today.
        </span>
        {currencies.length > 1 && (
          <span className="font-medium text-zinc-900 dark:text-white">
            Showing {selectedCurrency} only (currencies are never mixed)
          </span>
        )}
      </div>
    </section>
  );
}
