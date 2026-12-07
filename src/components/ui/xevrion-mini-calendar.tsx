"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
  useIsPresent,
  type Variants,
} from "motion/react";
import { Calendar, X } from "lucide-react";
import { cn } from "@/lib/utils";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const SLIDE = 56;

const GRID: Variants = {
  enter: (dir: number) => ({ x: dir * SLIDE, opacity: 0, filter: "blur(4px)" }),
  center: {
    x: 0,
    opacity: 1,
    filter: "blur(0px)",
    transition: { duration: 0.25, ease: EASE_OUT },
  },
  exit: (dir: number) => ({
    x: dir * -SLIDE * 0.6,
    opacity: 0,
    filter: "blur(2px)",
    transition: { duration: 0.18, ease: EASE_OUT },
  }),
};

const TITLE: Variants = {
  enter: { opacity: 0, filter: "blur(4px)" },
  center: {
    opacity: 1,
    filter: "blur(0px)",
    transition: { duration: 0.25, ease: EASE_OUT },
  },
  exit: {
    opacity: 0,
    filter: "blur(2px)",
    transition: { duration: 0.15, ease: EASE_OUT },
  },
};

const SELECT = { type: "spring", duration: 0.3, bounce: 0 } as const;

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const CELLS = 42;

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const isValidIso = (iso: string | undefined | null): iso is string =>
  Boolean(iso && /^\d{4}-\d{2}-\d{2}$/.test(iso));

const fromIso = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const monthIndex = (date: Date) => date.getFullYear() * 12 + date.getMonth();

const addDays = (iso: string, days: number) => {
  const date = fromIso(iso);
  return toIso(
    new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
  );
};

const addMonths = (iso: string, months: number) => {
  const date = fromIso(iso);
  const y = date.getFullYear();
  const m = date.getMonth() + months;
  const last = new Date(y, m + 1, 0).getDate();
  return toIso(new Date(y, m, Math.min(date.getDate(), last)));
};

const monthTitle = (month: number) =>
  new Date(Math.floor(month / 12), month % 12, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

const dayLabel = (date: Date) =>
  date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

const formatDisplayDate = (iso: string) => {
  if (!isValidIso(iso)) return "";
  return fromIso(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const noSubscribe = () => () => {};
const useToday = () =>
  useSyncExternalStore(
    noSubscribe,
    () => toIso(new Date()),
    () => null
  );

export function MiniCalendar({
  value,
  onSelect,
  className,
}: {
  value?: string;
  onSelect?: (iso: string) => void;
  className?: string;
}) {
  const today = useToday();
  const controlledIso = isValidIso(value) ? value : null;
  const [internalSelected, setInternalSelected] = useState<string | null>(
    controlledIso
  );
  const [focused, setFocused] = useState<string | null>(controlledIso);
  const [month, setMonth] = useState<number | null>(
    controlledIso ? monthIndex(fromIso(controlledIso)) : null
  );
  const [direction, setDirection] = useState(1);
  const moveFocus = useRef(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const selectedIso = controlledIso ?? internalSelected ?? today;
  const focusedIso = focused ?? selectedIso;
  const shownMonth =
    month ?? (selectedIso ? monthIndex(fromIso(selectedIso)) : null);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current
      ?.querySelector<HTMLButtonElement>(
        `[data-month="${shownMonth}"] [data-date="${focusedIso}"]`
      )
      ?.focus({ preventScroll: true });
  }, [focusedIso, shownMonth]);

  if (!today || !focusedIso || shownMonth === null) {
    return <Shell className={className} />;
  }

  const showMonth = (next: number) => {
    if (next === shownMonth) return;
    setDirection(next > shownMonth ? 1 : -1);
    setMonth(next);
  };

  const goTo = (iso: string, takeFocus: boolean) => {
    setFocused(iso);
    showMonth(monthIndex(fromIso(iso)));
    moveFocus.current = takeFocus;
  };

  const select = (iso: string) => {
    setInternalSelected(iso);
    goTo(iso, false);
    onSelect?.(iso);
  };

  const step = (months: number) => {
    const iso = addMonths(focusedIso, months);
    setFocused(iso);
    showMonth(monthIndex(fromIso(iso)));
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const weekday = fromIso(focusedIso).getDay();
    const years = event.shiftKey ? 12 : 1;
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(focusedIso, -1),
      ArrowRight: () => addDays(focusedIso, 1),
      ArrowUp: () => addDays(focusedIso, -7),
      ArrowDown: () => addDays(focusedIso, 7),
      Home: () => addDays(focusedIso, -weekday),
      End: () => addDays(focusedIso, 6 - weekday),
      PageUp: () => addMonths(focusedIso, -years),
      PageDown: () => addMonths(focusedIso, years),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    goTo(move(), true);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={cn(
          "w-[320px] max-w-full rounded-[24px] bg-background p-4 shadow-[0_0_0_1px_oklch(0_0_0/0.06),0_1px_2px_oklch(0_0_0/0.06),0_6px_16px_-6px_oklch(0_0_0/0.12)] dark:shadow-[0_0_0_1px_oklch(1_0_0/0.1),0_4px_12px_oklch(0_0_0/0.5),0_12px_28px_-6px_oklch(0_0_0/0.75)]",
          className
        )}
      >
        <div className="mb-2 flex h-9 items-center justify-between">
          <div aria-hidden className="relative flex-1 pl-2.5">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={shownMonth}
                variants={TITLE}
                initial="enter"
                animate="center"
                exit="exit"
                className="block whitespace-nowrap text-[15px] font-medium text-foreground"
              >
                {monthTitle(shownMonth)}
              </motion.span>
            </AnimatePresence>
          </div>
          <span id={titleId} className="sr-only" aria-live="polite">
            {monthTitle(shownMonth)}
          </span>
          <div className="flex">
            <MonthButton label="Previous month" onClick={() => step(-1)}>
              <path d="M10 3.5 5.5 8l4.5 4.5" />
            </MonthButton>
            <MonthButton label="Next month" onClick={() => step(1)}>
              <path d="m6 3.5 4.5 4.5L6 12.5" />
            </MonthButton>
          </div>
        </div>

        <div
          ref={gridRef}
          className="relative -m-1 overflow-hidden p-1"
          onKeyDown={onKeyDown}
        >
          <AnimatePresence mode="popLayout" initial={false} custom={direction}>
            <MonthGrid
              key={shownMonth}
              month={shownMonth}
              direction={direction}
              today={today}
              selected={selectedIso}
              focused={focusedIso}
              labelledBy={titleId}
              onSelect={select}
            />
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
}

function MonthGrid({
  ref,
  month,
  direction,
  today,
  selected,
  focused,
  labelledBy,
  onSelect,
}: {
  ref?: React.Ref<HTMLDivElement>;
  month: number;
  direction: number;
  today: string;
  selected: string | null;
  focused: string;
  labelledBy: string;
  onSelect: (iso: string) => void;
}) {
  const present = useIsPresent();
  const first = new Date(Math.floor(month / 12), month % 12, 1);
  const start = first.getDay();
  const days = Array.from(
    { length: CELLS },
    (_, i) => new Date(first.getFullYear(), first.getMonth(), i - start + 1)
  );
  const weeks = Array.from({ length: CELLS / 7 }, (_, w) =>
    days.slice(w * 7, w * 7 + 7)
  );

  return (
    <motion.div
      ref={ref}
      custom={direction}
      variants={GRID}
      initial="enter"
      animate="center"
      exit="exit"
      data-month={month}
      inert={!present}
    >
      <LayoutGroup id={`${labelledBy}-${month}`}>
        <table
          role="grid"
          aria-labelledby={labelledBy}
          className="w-full border-collapse"
        >
          <thead>
            <tr>
              {WEEKDAYS.map((day) => (
                <th
                  key={day}
                  scope="col"
                  abbr={day}
                  className="h-7 p-0 text-center text-xs font-medium text-muted-foreground"
                >
                  {day.slice(0, 2)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, w) => (
              <tr key={w}>
                {week.map((date) => {
                  const iso = toIso(date);
                  const isSelected = iso === selected;
                  const outside = monthIndex(date) !== month;
                  return (
                    <td
                      key={iso}
                      role="gridcell"
                      aria-selected={isSelected}
                      className="p-0"
                    >
                      <button
                        type="button"
                        data-date={iso}
                        tabIndex={iso === focused ? 0 : -1}
                        aria-label={dayLabel(date)}
                        aria-current={iso === today ? "date" : undefined}
                        onClick={() => onSelect(iso)}
                        className={cn(
                          "relative mx-auto flex size-10 touch-manipulation items-center justify-center rounded-full text-sm tabular-nums outline-hidden select-none",
                          "transition-[scale,color,background-color] duration-150 ease-out active:scale-[0.96] motion-reduce:transition-[color,background-color]",
                          "focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-foreground",
                          isSelected
                            ? "text-background"
                            : cn(
                                "hover:bg-foreground/[0.06]",
                                outside
                                  ? "text-muted-foreground/60"
                                  : "text-foreground"
                              )
                        )}
                      >
                        {isSelected && (
                          <motion.span
                            layoutId="selected"
                            aria-hidden
                            transition={SELECT}
                            className="absolute inset-0 rounded-full bg-foreground"
                          />
                        )}
                        <span className="relative">{date.getDate()}</span>
                        {iso === today && (
                          <span
                            aria-hidden
                            className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-current"
                          />
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </LayoutGroup>
    </motion.div>
  );
}

function Shell({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "w-[320px] max-w-full rounded-[24px] bg-background p-4 shadow-[0_0_0_1px_oklch(0_0_0/0.06),0_1px_2px_oklch(0_0_0/0.06),0_6px_16px_-6px_oklch(0_0_0/0.12)] dark:shadow-[0_0_0_1px_oklch(1_0_0/0.1),0_4px_12px_oklch(0_0_0/0.5),0_12px_28px_-6px_oklch(0_0_0/0.75)]",
        className
      )}
    >
      <div className="mb-2 h-9" />
      <div className="h-[268px]" />
    </div>
  );
}

function MonthButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-9 touch-manipulation items-center justify-center rounded-full text-muted-foreground outline-hidden transition-[scale,color,background-color] duration-150 ease-out select-none hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-foreground active:scale-[0.96] motion-reduce:transition-[color,background-color]"
    >
      <svg
        viewBox="0 0 16 16"
        className="size-4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {children}
      </svg>
    </button>
  );
}

export function MiniCalendarDatePicker({
  value,
  onChange,
  placeholder = "Select date",
  disabled = false,
  allowClear = false,
  compact = false,
  className,
}: {
  value: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  disabled?: boolean;
  allowClear?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const displayValue = formatDisplayDate(value);

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <div className="relative flex items-center">
        <button
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((prev) => !prev)}
          className={cn(
            "flex w-full items-center justify-between rounded-lg border border-zinc-300 bg-white text-left outline-none transition-colors focus:border-black focus:ring-2 focus:ring-black/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:focus:border-white",
            compact ? "px-3 py-1.5 text-sm" : "px-3 py-2 text-sm",
            displayValue
              ? "text-zinc-900 dark:text-white"
              : "text-zinc-400 dark:text-zinc-500"
          )}
        >
          <span className="truncate">{displayValue || placeholder}</span>
          <span className="ml-2 flex shrink-0 items-center gap-1.5 text-zinc-400 dark:text-zinc-500">
            {allowClear && displayValue && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Clear date"
                onClick={(event) => {
                  event.stopPropagation();
                  onChange("");
                }}
                className="rounded p-0.5 hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="size-3.5" />
              </span>
            )}
            <Calendar className="size-4" />
          </span>
        </button>
      </div>

      <AnimatePresence>
        {open && !disabled && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="absolute left-0 z-50 mt-2 origin-top-left"
          >
            <MiniCalendar
              key={value || "empty"}
              value={value}
              onSelect={(iso) => {
                onChange(iso);
                setOpen(false);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default MiniCalendar;
