"use client";

import { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Calendar,
  Clock,
  Phone,
  User,
  X,
  Pencil,
  CheckCircle2,
} from "lucide-react";
import { InteractiveHoverButton } from "@/components/ui/interactive-hover-button";

export type DayDrawerJob = {
  id: string;
  title: string;
  customerId: string;
  status: "Pending" | "In Progress" | "Completed";
  dueDate: string;
  scheduledDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  customerName: string;
  customerPhone?: string | null;
};

type DayDetailsDrawerProps = {
  selectedDate: Date | null;
  dateStr: string | null;
  todayStr: string;
  jobs: DayDrawerJob[];
  onClose: () => void;
  onEditJob: (jobId: string) => void;
  onScheduleNewJob: (date: Date) => void;
  onToggleComplete?: (jobId: string, currentStatus: DayDrawerJob["status"]) => void;
  updatingJobId?: string | null;
};

function formatTime12h(timeStr?: string | null): string {
  if (!timeStr) return "";
  const [hStr, mStr] = timeStr.split(":");
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
  const ampm = h >= 12 ? "PM" : "AM";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:${String(m).padStart(2, "0")} ${ampm}`;
}

export default function DayDetailsDrawer({
  selectedDate,
  dateStr,
  todayStr,
  jobs,
  onClose,
  onEditJob,
  onScheduleNewJob,
  onToggleComplete,
  updatingJobId,
}: DayDetailsDrawerProps) {
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!selectedDate) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedDate, onClose]);

  const isToday = Boolean(dateStr && dateStr === todayStr);
  const completedCount = jobs.filter((j) => j.status === "Completed").length;
  const inProgressCount = jobs.filter((j) => j.status === "In Progress").length;
  const pendingCount = jobs.filter((j) => j.status === "Pending").length;
  const completionPct =
    jobs.length > 0 ? Math.round((completedCount / jobs.length) * 100) : 0;

  const formattedWeekday = selectedDate
    ? selectedDate.toLocaleDateString("en-US", { weekday: "long" })
    : "";
  const formattedFullDate = selectedDate
    ? selectedDate.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "";

  return (
    <AnimatePresence>
      {selectedDate && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Day details for ${formattedFullDate}`}
        >
          {/* Frosted Backdrop */}
          <motion.div
            key="day-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.25, ease: "easeOut" }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            aria-hidden="true"
          />

          {/* Slide-Over Panel */}
          <motion.aside
            key="day-drawer-panel"
            initial={reduceMotion ? { opacity: 0 } : { x: "100%" }}
            animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { x: "100%" }}
            transition={{
              duration: reduceMotion ? 0 : 0.36,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-zinc-200 bg-white text-black shadow-2xl dark:border-neutral-800 dark:bg-[#0a0a0a] dark:text-white"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-6 py-5 dark:border-neutral-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                    {formattedWeekday}
                  </span>
                  {isToday && (
                    <span className="inline-flex items-center whitespace-nowrap rounded-full bg-black px-2 py-0.5 text-[10px] font-semibold text-white dark:bg-white dark:text-black">
                      Today
                    </span>
                  )}
                </div>
                <h2 className="mt-1 text-xl font-bold tracking-tight text-black dark:text-white">
                  {formattedFullDate}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  {jobs.length === 0
                    ? "No jobs scheduled or due"
                    : `${jobs.length} ${jobs.length === 1 ? "job" : "jobs"} · ${completedCount} completed · ${inProgressCount} active · ${pendingCount} pending`}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close day details"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition hover:border-zinc-400 hover:text-black dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-400 dark:hover:border-neutral-600 dark:hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Daily Summary Strip */}
            {jobs.length > 0 && (
              <div className="border-b border-zinc-200 bg-zinc-50/70 px-6 py-3.5 dark:border-neutral-800 dark:bg-[#111111]">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-600 dark:text-zinc-400">
                    Day completion
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-black dark:text-white">
                    {completionPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-neutral-800">
                  <div
                    className="h-full rounded-full bg-black transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] dark:bg-white"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {jobs.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200 bg-zinc-50/50 px-6 py-12 text-center dark:border-neutral-800 dark:bg-[#0f0f0f]">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-300">
                    <Calendar className="size-5" />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-black dark:text-white">
                    Open day on your schedule
                  </h3>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                    No jobs are scheduled or due on {formattedFullDate}. Click below to assign a new job for this date.
                  </p>
                  <div className="mt-5">
                    <InteractiveHoverButton
                      type="button"
                      text="Schedule a job"
                      onClick={() => onScheduleNewJob(selectedDate)}
                      className="px-5 py-2 text-xs"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {jobs.map((job, idx) => {
                    const isOverdue =
                      job.status !== "Completed" &&
                      Boolean(job.dueDate) &&
                      job.dueDate < todayStr;
                    const timeRange = job.startTime
                      ? job.endTime
                        ? `${formatTime12h(job.startTime)} – ${formatTime12h(job.endTime)}`
                        : formatTime12h(job.startTime)
                      : "All day / flexible time";

                    return (
                      <motion.div
                        key={job.id}
                        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: reduceMotion ? 0 : 0.25,
                          delay: reduceMotion ? 0 : Math.min(idx * 0.04, 0.2),
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-zinc-400 dark:border-neutral-800 dark:bg-[#111111] dark:hover:border-neutral-700"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-semibold text-black dark:text-white">
                              {job.title}
                            </h3>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="size-3.5 shrink-0" />
                                {timeRange}
                              </span>
                              {isOverdue && (
                                <span className="inline-flex items-center whitespace-nowrap rounded-full border border-red-500/25 bg-red-500/10 px-2 py-0.5 text-[10px] font-medium text-red-700 dark:text-red-400">
                                  Overdue
                                </span>
                              )}
                            </div>
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-medium tracking-wide ${
                              job.status === "Pending"
                                ? "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:border-amber-500/30 dark:text-amber-400"
                                : job.status === "In Progress"
                                ? "border-zinc-300 bg-zinc-100 text-zinc-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-zinc-100"
                                : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-400"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                job.status === "Pending"
                                  ? "bg-amber-500"
                                  : job.status === "In Progress"
                                  ? "bg-black dark:bg-white"
                                  : "bg-emerald-500"
                              }`}
                            />
                            {job.status}
                          </span>
                        </div>

                        <div className="mt-3 space-y-1.5 border-t border-zinc-100 pt-3 text-xs text-zinc-600 dark:border-neutral-800/80 dark:text-zinc-400">
                          <div className="flex items-center gap-2">
                            <User className="size-3.5 shrink-0 text-zinc-400" />
                            <span className="truncate font-medium text-black dark:text-zinc-200">
                              {job.customerName}
                            </span>
                          </div>
                          {job.customerPhone && (
                            <div className="flex items-center gap-2">
                              <Phone className="size-3.5 shrink-0 text-zinc-400" />
                              <a
                                href={`tel:${job.customerPhone}`}
                                className="hover:text-black hover:underline dark:hover:text-white"
                              >
                                {job.customerPhone}
                              </a>
                            </div>
                          )}
                          <div className="flex items-center justify-between pt-0.5 text-[11px] text-zinc-500">
                            <span>Due: {job.dueDate}</span>
                            {job.scheduledDate && (
                              <span>Scheduled: {job.scheduledDate}</span>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-neutral-800/80">
                          {onToggleComplete && (
                            <button
                              type="button"
                              disabled={updatingJobId === job.id}
                              onClick={() => onToggleComplete(job.id, job.status)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-zinc-400 hover:text-black disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-300 dark:hover:border-neutral-600 dark:hover:text-white"
                            >
                              <CheckCircle2 className="size-3.5" />
                              {updatingJobId === job.id
                                ? "Updating..."
                                : job.status === "Completed"
                                ? "Reopen"
                                : "Mark Completed"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditJob(job.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-black px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                          >
                            <Pencil className="size-3" />
                            Edit Job
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sticky Footer */}
            <div className="border-t border-zinc-200 bg-white px-6 py-4 dark:border-neutral-800 dark:bg-[#0a0a0a]">
              <InteractiveHoverButton
                type="button"
                text="Schedule job on this day"
                onClick={() => onScheduleNewJob(selectedDate)}
                className="w-full py-2.5 text-xs"
              />
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
