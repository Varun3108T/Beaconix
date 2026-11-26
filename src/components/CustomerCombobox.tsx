"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type ComboboxCustomer = {
  id: string;
  name: string;
  phone: string;
  status: "Active" | "Inactive";
};

type CustomerComboboxProps = {
  id?: string;
  customers: ComboboxCustomer[];
  value: string;
  onChange: (customerId: string) => void;
  disabled?: boolean;
  placeholder?: string;
  showInactiveToggle?: boolean;
};

export default function CustomerCombobox({
  id,
  customers,
  value,
  onChange,
  disabled = false,
  placeholder = "Search customer by name or phone...",
  showInactiveToggle = true,
}: CustomerComboboxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === value) ?? null,
    [customers, value]
  );

  const inactiveCount = useMemo(
    () => customers.filter((c) => c.status === "Inactive").length,
    [customers]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...customers]
      .filter((c) => {
        if (c.status === "Inactive" && !includeInactive && c.id !== value) {
          return false;
        }
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === "Active" ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
  }, [customers, query, includeInactive, value]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [isOpen]);

  const handleSelect = (customerId: string) => {
    onChange(customerId);
    setIsOpen(false);
    setQuery("");
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (event.key === "ArrowDown" || event.key === "Enter")) {
      event.preventDefault();
      setIsOpen(true);
      setHighlightedIndex(0);
      return;
    }

    if (!isOpen) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filteredOptions[highlightedIndex];
      if (target) {
        handleSelect(target.id);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setIsOpen(false);
      setQuery("");
    }
  };

  const safeHighlight =
    filteredOptions.length === 0
      ? -1
      : Math.min(highlightedIndex, filteredOptions.length - 1);

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={id ? `${id}-listbox` : undefined}
          aria-autocomplete="list"
          disabled={disabled}
          placeholder={
            selectedCustomer
              ? `${selectedCustomer.name} (${selectedCustomer.phone})`
              : placeholder
          }
          value={
            isOpen
              ? query
              : selectedCustomer
              ? `${selectedCustomer.name} (${selectedCustomer.phone})`
              : ""
          }
          onFocus={() => {
            if (!disabled) {
              setIsOpen(true);
              setHighlightedIndex(0);
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setHighlightedIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-16 pl-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white"
        />

        <div className="absolute right-2 flex items-center gap-1">
          {value && !disabled && (
            <button
              type="button"
              aria-label="Clear selected customer"
              onClick={() => {
                onChange("");
                setQuery("");
                inputRef.current?.focus();
              }}
              className="rounded px-1.5 py-0.5 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#3f3f46] dark:hover:text-white"
            >
              ✕
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label="Toggle customer list"
            onClick={() => {
              if (disabled) return;
              if (isOpen) {
                setIsOpen(false);
                setQuery("");
              } else {
                setIsOpen(true);
                setHighlightedIndex(0);
                inputRef.current?.focus();
              }
            }}
            className="rounded px-1 text-xs text-slate-500 dark:text-slate-400"
          >
            ▾
          </button>
        </div>
      </div>

      {isOpen && !disabled && (
        <div className="absolute z-40 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-[#3f3f46] dark:bg-[#18181b]">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3 py-1.5 text-[11px] text-slate-500 dark:border-[#2f2f35] dark:bg-[#202024] dark:text-slate-400">
            <span>
              {filteredOptions.length}{" "}
              {filteredOptions.length === 1 ? "customer" : "customers"}
            </span>
            {showInactiveToggle && inactiveCount > 0 && (
              <button
                type="button"
                onClick={() => setIncludeInactive((prev) => !prev)}
                className="font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                {includeInactive
                  ? "Hide inactive"
                  : `Show inactive (${inactiveCount})`}
              </button>
            )}
          </div>

          <ul
            id={id ? `${id}-listbox` : undefined}
            role="listbox"
            className="max-h-60 overflow-y-auto py-1"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                No matching active customers found.
              </li>
            ) : (
              filteredOptions.map((customer, index) => {
                const isSelected = customer.id === value;
                const isHighlighted = index === safeHighlight;
                return (
                  <li
                    key={customer.id}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(customer.id);
                    }}
                    className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm ${
                      isHighlighted
                        ? "bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200"
                        : isSelected
                        ? "bg-slate-100 font-medium text-slate-900 dark:bg-[#27272a] dark:text-white"
                        : "text-slate-800 dark:text-slate-200"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{customer.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {customer.phone}
                      </p>
                    </div>
                    {customer.status === "Inactive" && (
                      <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-zinc-700 dark:text-zinc-200">
                        Inactive
                      </span>
                    )}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
