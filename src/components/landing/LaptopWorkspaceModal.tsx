"use client";

import { useEffect, useState, useMemo } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  X,
  Users,
  Briefcase,
  Calendar as CalendarIcon,
  LayoutDashboard,
  FileText,
  Receipt,
  CreditCard,
  BarChart3,
  ArrowUpRight,
  Check,
  Plus,
  Search,
} from "lucide-react";
import BeaconixLogo from "@/components/BeaconixLogo";

type TopSection = "workspace" | "quotations" | "invoices" | "payments" | "reports";
type WorkspaceTab = "overview" | "customers" | "jobs" | "calendar";
type JobStatus = "Scheduled" | "In Progress" | "Completed";

interface CustomerItem {
  id: string;
  name: string;
  contact: string;
  city: string;
  status: "Active" | "Inactive";
  jobs: number;
}

interface JobItem {
  id: string;
  title: string;
  client: string;
  day: number;
  time: string;
  status: JobStatus;
}

interface QuotationItem {
  code: string;
  client: string;
  amount: number;
  status: "Approved" | "Sent" | "Draft" | "Converted";
  convertedInvoice?: string;
}

interface InvoiceItem {
  code: string;
  client: string;
  total: number;
  paid: number;
  status: "Paid" | "Partial" | "Sent";
}

interface PaymentItem {
  ref: string;
  invoice: string;
  client: string;
  method: "UPI" | "Bank Transfer";
  amount: number;
  date: string;
}

const TOP_NAV: { id: TopSection; label: string }[] = [
  { id: "workspace", label: "Workspace" },
  { id: "quotations", label: "Quotations" },
  { id: "invoices", label: "Invoices" },
  { id: "payments", label: "Payments" },
  { id: "reports", label: "Reports" },
];

const WORKSPACE_SIDEBAR: {
  id: WorkspaceTab;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "customers", label: "Customers", icon: Users },
  { id: "jobs", label: "Jobs", icon: Briefcase },
  { id: "calendar", label: "Calendar", icon: CalendarIcon },
];

const INITIAL_CUSTOMERS: CustomerItem[] = [
  { id: "c1", name: "Apex Electrical Works", contact: "Rohan Mehta", city: "Bengaluru", status: "Active", jobs: 4 },
  { id: "c2", name: "Vanguard Interiors", contact: "Ananya Nair", city: "Mumbai", status: "Active", jobs: 3 },
  { id: "c3", name: "Meridian HVAC Systems", contact: "Karthik Rao", city: "Hyderabad", status: "Active", jobs: 2 },
  { id: "c4", name: "Solstice Solar Pvt Ltd", contact: "Devika Sen", city: "Pune", status: "Inactive", jobs: 1 },
];

const INITIAL_JOBS: JobItem[] = [
  { id: "j1", title: "Panel Upgrade & Load Audit", client: "Apex Electrical Works", day: 9, time: "10:30 AM", status: "In Progress" },
  { id: "j2", title: "Studio Lighting Fitout", client: "Vanguard Interiors", day: 9, time: "2:00 PM", status: "Scheduled" },
  { id: "j3", title: "Chiller Duct Calibration", client: "Meridian HVAC Systems", day: 10, time: "9:15 AM", status: "Scheduled" },
  { id: "j4", title: "Inverter Commissioning", client: "Solstice Solar Pvt Ltd", day: 14, time: "11:00 AM", status: "Completed" },
];

const INITIAL_QUOTATIONS: QuotationItem[] = [
  { code: "QT-0018", client: "Apex Electrical Works", amount: 10620, status: "Approved" },
  { code: "QT-0017", client: "Vanguard Interiors", amount: 34810, status: "Sent" },
  { code: "QT-0016", client: "Meridian HVAC Systems", amount: 18290, status: "Draft" },
];

const INITIAL_INVOICES: InvoiceItem[] = [
  { code: "INV-0042", client: "Apex Electrical Works", total: 10620, paid: 10620, status: "Paid" },
  { code: "INV-0041", client: "Vanguard Interiors", total: 34810, paid: 20000, status: "Partial" },
  { code: "INV-0040", client: "Meridian HVAC Systems", total: 22420, paid: 0, status: "Sent" },
];

const INITIAL_PAYMENTS: PaymentItem[] = [
  { ref: "RCPT-108", invoice: "INV-0042", client: "Apex Electrical Works", method: "UPI", amount: 10620, date: "Today" },
  { ref: "RCPT-107", invoice: "INV-0041", client: "Vanguard Interiors", method: "Bank Transfer", amount: 20000, date: "Yesterday" },
  { ref: "RCPT-106", invoice: "INV-0039", client: "Solstice Solar Pvt Ltd", method: "UPI", amount: 15340, date: "3 days ago" },
];

const REPORT_BARS = [
  { month: "Jul", pct: 48, billed: 118000, collected: 112000 },
  { month: "Aug", pct: 62, billed: 146000, collected: 139500 },
  { month: "Sep", pct: 55, billed: 132000, collected: 124000 },
  { month: "Oct", pct: 78, billed: 184000, collected: 176200 },
  { month: "Nov", pct: 86, billed: 208000, collected: 198400 },
  { month: "Dec", pct: 95, billed: 242000, collected: 231800 },
];

function formatINR(amount: number) {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function getJobDot(status: JobStatus) {
  if (status === "Completed") return "bg-emerald-500";
  if (status === "In Progress") return "bg-amber-500";
  return "bg-sky-500";
}

function nextJobStatus(status: JobStatus): JobStatus {
  if (status === "Scheduled") return "In Progress";
  if (status === "In Progress") return "Completed";
  return "Scheduled";
}

interface LaptopWorkspaceModalProps {
  open: boolean;
  onClose: () => void;
}

export default function LaptopWorkspaceModal({
  open,
  onClose,
}: LaptopWorkspaceModalProps) {
  const [section, setSection] = useState<TopSection>("workspace");
  const [wsTab, setWsTab] = useState<WorkspaceTab>("overview");

  // Live interactive workspace state
  const [customers, setCustomers] = useState<CustomerItem[]>(INITIAL_CUSTOMERS);
  const [customerSearch, setCustomerSearch] = useState("");
  const [newCustomerName, setNewCustomerName] = useState("");
  const [showAddCustomer, setShowAddCustomer] = useState(false);

  const [jobs, setJobs] = useState<JobItem[]>(INITIAL_JOBS);
  const [jobFilter, setJobFilter] = useState<"All" | JobStatus>("All");
  const [newJobTitle, setNewJobTitle] = useState("");
  const [selectedDay, setSelectedDay] = useState<number>(9);

  const [quotations, setQuotations] = useState<QuotationItem[]>(INITIAL_QUOTATIONS);
  const [invoices, setInvoices] = useState<InvoiceItem[]>(INITIAL_INVOICES);
  const [payments, setPayments] = useState<PaymentItem[]>(INITIAL_PAYMENTS);
  const [paymentFilter, setPaymentFilter] = useState<"All" | "UPI" | "Bank Transfer">("All");
  const [selectedBarIdx, setSelectedBarIdx] = useState<number>(5);
  const [toast, setToast] = useState<string | null>(null);

  const reduceMotion = useReducedMotion();

  const pushToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  // Derived live KPIs
  const activeClientsCount = useMemo(
    () => 52 + customers.filter((c) => c.status === "Active").length,
    [customers]
  );
  const openJobsCount = useMemo(
    () => 11 + jobs.filter((j) => j.status !== "Completed").length,
    [jobs]
  );
  const pendingAmount = useMemo(
    () => invoices.reduce((sum, inv) => sum + Math.max(0, inv.total - inv.paid), 0),
    [invoices]
  );
  const collectedAmount = useMemo(
    () => 195840 + payments.reduce((sum, p) => sum + p.amount, 0),
    [payments]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.contact.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const filteredJobs = useMemo(() => {
    if (jobFilter === "All") return jobs;
    return jobs.filter((j) => j.status === jobFilter);
  }, [jobs, jobFilter]);

  const dayJobs = useMemo(
    () => jobs.filter((j) => j.day === selectedDay),
    [jobs, selectedDay]
  );

  const filteredPayments = useMemo(() => {
    if (paymentFilter === "All") return payments;
    return payments.filter((p) => p.method === paymentFilter);
  }, [payments, paymentFilter]);

  // Interactive handlers
  const toggleCustomerStatus = (id: string) => {
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, status: c.status === "Active" ? "Inactive" : "Active" }
          : c
      )
    );
  };

  const handleAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCustomerName.trim();
    if (!trimmed) return;
    setCustomers((prev) => [
      {
        id: `c-${prev.length + 1}`,
        name: trimmed,
        contact: "Primary Contact",
        city: "Bengaluru",
        status: "Active",
        jobs: 0,
      },
      ...prev,
    ]);
    setNewCustomerName("");
    setShowAddCustomer(false);
    pushToast(`Added customer "${trimmed}"`);
  };

  const cycleJob = (id: string) => {
    setJobs((prev) =>
      prev.map((j) => {
        if (j.id !== id) return j;
        const next = nextJobStatus(j.status);
        pushToast(`${j.title} → ${next}`);
        return { ...j, status: next };
      })
    );
  };

  const handleAddJob = (e: React.FormEvent, dayOverride?: number) => {
    e.preventDefault();
    const trimmed = newJobTitle.trim();
    if (!trimmed) return;
    const targetDay = dayOverride ?? selectedDay;
    setJobs((prev) => [
      {
        id: `j-${prev.length + 1}`,
        title: trimmed,
        client: customers[0]?.name ?? "Apex Electrical Works",
        day: targetDay,
        time: "4:00 PM",
        status: "Scheduled",
      },
      ...prev,
    ]);
    setNewJobTitle("");
    pushToast(`Scheduled "${trimmed}" on Dec ${targetDay}`);
  };

  const handleConvertQuotation = (code: string) => {
    const qt = quotations.find((q) => q.code === code);
    if (!qt || qt.status === "Converted") return;
    const nextInvCode = `INV-00${43 + invoices.length - INITIAL_INVOICES.length}`;
    setQuotations((prev) =>
      prev.map((q) =>
        q.code === code
          ? { ...q, status: "Converted", convertedInvoice: nextInvCode }
          : q
      )
    );
    setInvoices((prev) => [
      {
        code: nextInvCode,
        client: qt.client,
        total: qt.amount,
        paid: 0,
        status: "Sent",
      },
      ...prev,
    ]);
    pushToast(`Converted ${code} → ${nextInvCode}`);
  };

  const handleRecordPayment = (code: string) => {
    const inv = invoices.find((i) => i.code === code);
    if (!inv || inv.status === "Paid") return;
    const balance = inv.total - inv.paid;
    const nextRef = `RCPT-${109 + payments.length - INITIAL_PAYMENTS.length}`;
    setInvoices((prev) =>
      prev.map((i) =>
        i.code === code ? { ...i, paid: i.total, status: "Paid" } : i
      )
    );
    setPayments((prev) => [
      {
        ref: nextRef,
        invoice: inv.code,
        client: inv.client,
        method: "UPI",
        amount: balance,
        date: "Just now",
      },
      ...prev,
    ]);
    pushToast(`Recorded ${formatINR(balance)} for ${code}`);
  };

  if (typeof document === "undefined") return null;

  const activeBar = REPORT_BARS[selectedBarIdx] ?? REPORT_BARS[5];

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Interactive Beaconix Workspace Laptop Preview"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          onClick={onClose}
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#fafafa]/90 p-3 backdrop-blur-xl sm:p-6 dark:bg-[#050507]/92"
          style={{ perspective: 1800 }}
        >
          {/* Top bar */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.35, delay: 0.12 }}
            onClick={(e) => e.stopPropagation()}
            className="mb-3 flex w-full max-w-5xl items-center justify-between gap-3 sm:mb-4"
          >
            <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="font-mono text-[11px] uppercase tracking-widest text-black dark:text-white">
                Interactive Workspace
              </span>
              <span className="hidden text-zinc-400 sm:inline dark:text-zinc-500">
                — add clients, update jobs, convert quotes &amp; record payments live
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-full bg-black px-3.5 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-85 dark:bg-white dark:text-black"
              >
                Open full app
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close laptop preview"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300 bg-white/90 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-black hover:text-black dark:border-neutral-800 dark:bg-neutral-900/90 dark:text-zinc-300 dark:hover:border-white dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                <span>Esc</span>
              </button>
            </div>
          </motion.div>

          {/* 3D Rotating & Approaching Laptop */}
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={
              reduceMotion
                ? { opacity: 0, scale: 0.94 }
                : {
                    opacity: 0,
                    scale: 0.28,
                    rotateY: -54,
                    rotateX: 28,
                    rotateZ: -6,
                    y: 72,
                  }
            }
            animate={{
              opacity: 1,
              scale: 1,
              rotateY: 0,
              rotateX: 0,
              rotateZ: 0,
              y: 0,
            }}
            exit={
              reduceMotion
                ? { opacity: 0, scale: 0.94 }
                : {
                    opacity: 0,
                    scale: 0.3,
                    rotateY: 46,
                    rotateX: 22,
                    rotateZ: 4,
                    y: 64,
                  }
            }
            transition={{
              duration: 0.9,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="w-full max-w-5xl"
          >
            {/* Laptop Lid / Display Housing */}
            <div className="relative mx-auto w-[94%] rounded-t-[20px] border-[2px] border-zinc-700/80 bg-[#0c0c0f] p-2 pb-2.5 shadow-[0_30px_90px_-20px_rgba(0,0,0,0.45)] sm:rounded-t-[26px] sm:p-3 sm:pb-3.5 dark:border-zinc-700 dark:shadow-[0_36px_110px_-20px_rgba(0,0,0,0.95)]">
              {/* Top camera notch */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-2 left-1/2 z-20 flex h-3.5 w-24 -translate-x-1/2 items-center justify-center rounded-b-lg bg-[#0c0c0f] sm:top-3 sm:h-4 sm:w-28"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-700 ring-1 ring-zinc-600/70" />
              </div>

              {/* Interactive Screen Viewport */}
              <div className="relative flex h-[58vh] min-h-[370px] max-h-[590px] w-full flex-col overflow-hidden rounded-[12px] bg-[#fafafa] text-black ring-1 ring-white/10 sm:rounded-[16px] dark:bg-[#09090b] dark:text-white">
                {/* Sweeping glass sheen on open */}
                {!reduceMotion && (
                  <motion.div
                    aria-hidden="true"
                    initial={{ x: "-120%", opacity: 0.45 }}
                    animate={{ x: "140%", opacity: 0 }}
                    transition={{ duration: 1.1, delay: 0.25, ease: "easeOut" }}
                    className="pointer-events-none absolute inset-y-0 z-30 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/30 to-transparent dark:via-white/15"
                  />
                )}

                {/* Workspace Top Navbar */}
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200/90 bg-white/95 px-3 py-2.5 pt-4 sm:px-5 dark:border-neutral-800 dark:bg-[#0c0c0e]/95">
                  <div className="flex items-center gap-2">
                    <BeaconixLogo className="h-5 w-5 text-black dark:text-white" />
                    <span className="font-brand text-xs font-bold tracking-tight sm:text-sm">
                      Beaconix
                    </span>
                  </div>

                  {/* Top-level module tabs */}
                  <div className="flex items-center gap-0.5 rounded-full border border-zinc-200 bg-zinc-100/80 p-0.5 sm:gap-1 dark:border-neutral-800 dark:bg-neutral-900">
                    {TOP_NAV.map((item) => {
                      const isActive = section === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSection(item.id)}
                          className={`cursor-pointer rounded-full px-2 py-1 text-[10px] font-medium transition-colors sm:px-3 sm:text-[11px] ${
                            isActive
                              ? "bg-black text-white dark:bg-white dark:text-black"
                              : "text-zinc-600 hover:text-black dark:text-zinc-400 dark:hover:text-white"
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="hidden items-center gap-2 sm:flex">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                      Acme Ops
                    </span>
                  </div>
                </div>

                {/* Workspace Body */}
                <div className="relative flex min-h-0 flex-1 overflow-hidden">
                  {/* Contextual Sidebar (when Workspace is active) */}
                  {section === "workspace" && (
                    <aside className="hidden w-40 shrink-0 flex-col gap-1 border-r border-zinc-200/80 bg-white/70 p-2.5 sm:flex dark:border-neutral-800/90 dark:bg-[#0b0b0d]">
                      <p className="px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-widest text-zinc-400">
                        Workspace
                      </p>
                      {WORKSPACE_SIDEBAR.map((item) => {
                        const Icon = item.icon;
                        const isActive = wsTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setWsTab(item.id)}
                            className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                              isActive
                                ? "bg-zinc-900 text-white dark:bg-white dark:text-black"
                                : "text-zinc-600 hover:bg-zinc-100 hover:text-black dark:text-zinc-400 dark:hover:bg-neutral-900 dark:hover:text-white"
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {item.label}
                          </button>
                        );
                      })}
                    </aside>
                  )}

                  {/* Main Interactive Screen Pane */}
                  <div className="no-scrollbar flex-1 overflow-y-auto p-4 sm:p-5">
                    <AnimatePresence mode="wait">
                      {/* WORKSPACE -> OVERVIEW */}
                      {section === "workspace" && wsTab === "overview" && (
                        <motion.div
                          key="ws-overview"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.16 }}
                          className="space-y-4 text-left"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <h3 className="text-sm font-semibold tracking-tight sm:text-base">
                                Operations Overview
                              </h3>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                Click any KPI card or job status below to interact live
                              </p>
                            </div>
                            <div className="flex gap-1 sm:hidden">
                              {WORKSPACE_SIDEBAR.map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => setWsTab(item.id)}
                                  className={`cursor-pointer rounded-md px-2 py-1 text-[10px] font-medium ${
                                    wsTab === item.id
                                      ? "bg-black text-white dark:bg-white dark:text-black"
                                      : "bg-zinc-100 text-zinc-600 dark:bg-neutral-900 dark:text-zinc-400"
                                  }`}
                                >
                                  {item.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Live Reactive KPI Strip */}
                          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                            <button
                              type="button"
                              onClick={() => setWsTab("customers")}
                              className="cursor-pointer rounded-xl border border-zinc-200/90 bg-white p-3 text-left transition-colors hover:border-black dark:border-neutral-800 dark:bg-neutral-950 dark:hover:border-white/70"
                            >
                              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                Active Clients
                              </p>
                              <p className="mt-1 font-mono text-base font-bold tabular-nums sm:text-lg">
                                {activeClientsCount}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => setWsTab("jobs")}
                              className="cursor-pointer rounded-xl border border-zinc-200/90 bg-white p-3 text-left transition-colors hover:border-black dark:border-neutral-800 dark:bg-neutral-950 dark:hover:border-white/70"
                            >
                              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                Open Jobs
                              </p>
                              <p className="mt-1 font-mono text-base font-bold tabular-nums sm:text-lg">
                                {openJobsCount}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSection("invoices")}
                              className="cursor-pointer rounded-xl border border-zinc-200/90 bg-white p-3 text-left transition-colors hover:border-black dark:border-neutral-800 dark:bg-neutral-950 dark:hover:border-white/70"
                            >
                              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                Pending GST
                              </p>
                              <p className="mt-1 font-mono text-base font-bold tabular-nums sm:text-lg">
                                {formatINR(pendingAmount)}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSection("payments")}
                              className="cursor-pointer rounded-xl border border-zinc-200/90 bg-white p-3 text-left transition-colors hover:border-black dark:border-neutral-800 dark:bg-neutral-950 dark:hover:border-white/70"
                            >
                              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                Collected
                              </p>
                              <p className="mt-1 font-mono text-base font-bold tabular-nums sm:text-lg">
                                {formatINR(collectedAmount)}
                              </p>
                            </button>
                          </div>

                          {/* Two-column interactive panels */}
                          <div className="grid gap-3 md:grid-cols-2">
                            <div className="rounded-xl border border-zinc-200/90 bg-white p-3.5 dark:border-neutral-800 dark:bg-neutral-950">
                              <div className="flex items-center justify-between">
                                <p className="text-xs font-semibold">Today&apos;s Job Pipeline</p>
                                <button
                                  type="button"
                                  onClick={() => setWsTab("jobs")}
                                  className="cursor-pointer font-mono text-[10px] text-zinc-500 hover:text-black dark:hover:text-white"
                                >
                                  Manage →
                                </button>
                              </div>
                              <div className="mt-2.5 space-y-2">
                                {jobs.slice(0, 3).map((job) => (
                                  <div
                                    key={job.id}
                                    className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-2 first:border-0 first:pt-0 dark:border-neutral-900"
                                  >
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-medium">{job.title}</p>
                                      <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                                        {job.client} · Dec {job.day} · {job.time}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => cycleJob(job.id)}
                                      title="Click to cycle job status"
                                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-medium hover:bg-zinc-100 dark:hover:bg-neutral-900"
                                    >
                                      <span className={`h-1.5 w-1.5 rounded-full ${getJobDot(job.status)}`} />
                                      {job.status}
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="rounded-xl border border-zinc-200/90 bg-white p-3.5 dark:border-neutral-800 dark:bg-neutral-950">
                              <div className="flex items-center justify-between">
                                <p className="text-xs font-semibold">Recent Invoices</p>
                                <button
                                  type="button"
                                  onClick={() => setSection("invoices")}
                                  className="cursor-pointer font-mono text-[10px] text-zinc-500 hover:text-black dark:hover:text-white"
                                >
                                  Open billing →
                                </button>
                              </div>
                              <div className="mt-2.5 space-y-2">
                                {invoices.slice(0, 3).map((inv) => (
                                  <div
                                    key={inv.code}
                                    className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-2 first:border-0 first:pt-0 dark:border-neutral-900"
                                  >
                                    <div className="min-w-0">
                                      <p className="font-mono text-xs font-semibold">{inv.code}</p>
                                      <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                                        {inv.client}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <div className="text-right">
                                        <p className="font-mono text-xs font-semibold">
                                          {formatINR(inv.total)}
                                        </p>
                                        <span className="inline-flex items-center gap-1 text-[10px]">
                                          <span
                                            className={`h-1.5 w-1.5 rounded-full ${
                                              inv.status === "Paid"
                                                ? "bg-emerald-500"
                                                : inv.status === "Partial"
                                                ? "bg-amber-500"
                                                : "bg-sky-500"
                                            }`}
                                          />
                                          {inv.status}
                                        </span>
                                      </div>
                                      {inv.status !== "Paid" && (
                                        <button
                                          type="button"
                                          onClick={() => handleRecordPayment(inv.code)}
                                          className="cursor-pointer rounded-md bg-black px-2 py-1 text-[10px] font-medium text-white hover:opacity-85 dark:bg-white dark:text-black"
                                        >
                                          Pay
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      )}

                      {/* WORKSPACE -> CUSTOMERS */}
                      {section === "workspace" && wsTab === "customers" && (
                        <motion.div
                          key="ws-customers"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.16 }}
                          className="space-y-3 text-left"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold">
                              Customers ({filteredCustomers.length})
                            </h3>
                            <div className="flex items-center gap-2">
                              <div className="relative">
                                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3 w-3 -translate-y-1/2 text-zinc-400" />
                                <input
                                  type="text"
                                  value={customerSearch}
                                  onChange={(e) => setCustomerSearch(e.target.value)}
                                  placeholder="Search clients..."
                                  className="h-7 w-36 rounded-lg border border-zinc-200 bg-white pr-2 pl-7 text-[11px] outline-none focus:border-black sm:w-44 dark:border-neutral-800 dark:bg-neutral-950 dark:focus:border-white"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => setShowAddCustomer((v) => !v)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg bg-black px-2.5 text-[11px] font-medium text-white hover:opacity-85 dark:bg-white dark:text-black"
                              >
                                <Plus className="h-3 w-3" />
                                Add
                              </button>
                            </div>
                          </div>

                          {showAddCustomer && (
                            <form
                              onSubmit={handleAddCustomer}
                              className="flex items-center gap-2 rounded-xl border border-zinc-300 bg-white p-2.5 dark:border-neutral-700 dark:bg-neutral-950"
                            >
                              <input
                                type="text"
                                value={newCustomerName}
                                onChange={(e) => setNewCustomerName(e.target.value)}
                                placeholder="Company or customer name..."
                                autoFocus
                                className="h-7 flex-1 bg-transparent px-2 text-xs outline-none"
                              />
                              <button
                                type="submit"
                                className="h-7 cursor-pointer rounded-lg bg-black px-3 text-[11px] font-medium text-white dark:bg-white dark:text-black"
                              >
                                Save
                              </button>
                            </form>
                          )}

                          <div className="grid gap-2.5 sm:grid-cols-2">
                            {filteredCustomers.map((c) => (
                              <div
                                key={c.id}
                                className="rounded-xl border border-zinc-200/90 bg-white p-3.5 dark:border-neutral-800 dark:bg-neutral-950"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-semibold">{c.name}</p>
                                  <button
                                    type="button"
                                    onClick={() => toggleCustomerStatus(c.id)}
                                    title="Click to toggle Active / Inactive"
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-medium hover:bg-zinc-100 dark:hover:bg-neutral-900"
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        c.status === "Active" ? "bg-emerald-500" : "bg-zinc-400"
                                      }`}
                                    />
                                    {c.status}
                                  </button>
                                </div>
                                <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                                  {c.contact} · {c.city}
                                </p>
                                <p className="mt-2 font-mono text-[10px] text-zinc-500">
                                  {c.jobs} linked job{c.jobs === 1 ? "" : "s"}
                                </p>
                              </div>
                            ))}
                          </div>
                        </motion.div>
                      )}

                      {/* WORKSPACE -> JOBS */}
                      {section === "workspace" && wsTab === "jobs" && (
                        <motion.div
                          key="ws-jobs"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.16 }}
                          className="space-y-3 text-left"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold">Active Job Pipeline</h3>
                            <div className="flex items-center gap-1">
                              {(["All", "Scheduled", "In Progress", "Completed"] as const).map(
                                (f) => (
                                  <button
                                    key={f}
                                    type="button"
                                    onClick={() => setJobFilter(f)}
                                    className={`cursor-pointer rounded-full px-2.5 py-1 text-[10px] font-medium transition-colors ${
                                      jobFilter === f
                                        ? "bg-black text-white dark:bg-white dark:text-black"
                                        : "bg-zinc-100 text-zinc-600 hover:text-black dark:bg-neutral-900 dark:text-zinc-400 dark:hover:text-white"
                                    }`}
                                  >
                                    {f}
                                  </button>
                                )
                              )}
                            </div>
                          </div>

                          <form
                            onSubmit={(e) => handleAddJob(e)}
                            className="flex items-center gap-2 rounded-xl border border-zinc-200/90 bg-white p-2 dark:border-neutral-800 dark:bg-neutral-950"
                          >
                            <input
                              type="text"
                              value={newJobTitle}
                              onChange={(e) => setNewJobTitle(e.target.value)}
                              placeholder="Quick-add a new job (e.g. Transformer inspection)..."
                              className="h-7 flex-1 bg-transparent px-2 text-xs outline-none"
                            />
                            <button
                              type="submit"
                              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg bg-black px-3 text-[11px] font-medium text-white dark:bg-white dark:text-black"
                            >
                              <Plus className="h-3 w-3" />
                              Add Job
                            </button>
                          </form>

                          <div className="space-y-2">
                            {filteredJobs.map((job) => (
                              <div
                                key={job.id}
                                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/90 bg-white p-3.5 dark:border-neutral-800 dark:bg-neutral-950"
                              >
                                <div>
                                  <p className="text-xs font-semibold">{job.title}</p>
                                  <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                                    {job.client} · Dec {job.day} · {job.time}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => cycleJob(job.id)}
                                  title="Click to advance status"
                                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium hover:border-black dark:border-neutral-800 dark:hover:border-white"
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${getJobDot(job.status)}`} />
                                  {job.status}
                                </button>
                              </div>
                            ))}
                          </div>
                        </motion.div>
                      )}

                      {/* WORKSPACE -> CALENDAR */}
                      {section === "workspace" && wsTab === "calendar" && (
                        <motion.div
                          key="ws-calendar"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.16 }}
                          className="space-y-3 text-left"
                        >
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold">December 2026 · Job Calendar</h3>
                            <span className="font-mono text-[10px] text-zinc-500">
                              Click any date to inspect
                            </span>
                          </div>
                          <div className="grid grid-cols-7 gap-1.5 text-center">
                            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                              <span key={d} className="font-mono text-[10px] text-zinc-400">
                                {d}
                              </span>
                            ))}
                            {Array.from({ length: 14 }, (_, i) => i + 7).map((day) => {
                              const count = jobs.filter((j) => j.day === day).length;
                              const isSelected = day === selectedDay;
                              return (
                                <button
                                  key={day}
                                  type="button"
                                  onClick={() => setSelectedDay(day)}
                                  className={`flex h-14 cursor-pointer flex-col items-start justify-between rounded-lg border p-1.5 text-left transition-colors ${
                                    isSelected
                                      ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
                                      : "border-zinc-200/80 bg-white hover:border-zinc-400 dark:border-neutral-800 dark:bg-neutral-950 dark:hover:border-neutral-600"
                                  }`}
                                >
                                  <span className="font-mono text-[10px] font-semibold">
                                    {day}
                                  </span>
                                  {count > 0 && (
                                    <span
                                      className={`truncate text-[9px] font-medium ${
                                        isSelected
                                          ? "opacity-90"
                                          : "text-zinc-500 dark:text-zinc-400"
                                      }`}
                                    >
                                      {count} visit{count === 1 ? "" : "s"}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          {/* Selected Day Agenda */}
                          <div className="rounded-xl border border-zinc-200/90 bg-white p-3.5 dark:border-neutral-800 dark:bg-neutral-950">
                            <div className="flex items-center justify-between">
                              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider">
                                Dec {selectedDay}, 2026 — {dayJobs.length} scheduled
                              </p>
                            </div>
                            {dayJobs.length === 0 ? (
                              <p className="mt-2 text-xs text-zinc-500">
                                No site visits scheduled for Dec {selectedDay}. Add one below:
                              </p>
                            ) : (
                              <div className="mt-2 space-y-1.5">
                                {dayJobs.map((j) => (
                                  <div
                                    key={j.id}
                                    className="flex items-center justify-between text-xs"
                                  >
                                    <span>
                                      {j.time} — <strong>{j.title}</strong> ({j.client})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => cycleJob(j.id)}
                                      className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-medium"
                                    >
                                      <span className={`h-1.5 w-1.5 rounded-full ${getJobDot(j.status)}`} />
                                      {j.status}
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                            <form
                              onSubmit={(e) => handleAddJob(e, selectedDay)}
                              className="mt-2.5 flex items-center gap-2 border-t border-zinc-100 pt-2.5 dark:border-neutral-900"
                            >
                              <input
                                type="text"
                                value={newJobTitle}
                                onChange={(e) => setNewJobTitle(e.target.value)}
                                placeholder={`Schedule visit for Dec ${selectedDay}...`}
                                className="h-7 flex-1 bg-transparent text-xs outline-none"
                              />
                              <button
                                type="submit"
                                className="h-7 cursor-pointer rounded-lg bg-black px-2.5 text-[10px] font-medium text-white dark:bg-white dark:text-black"
                              >
                                + Schedule
                              </button>
                            </form>
                          </div>
                        </motion.div>
                      )}

                      {/* QUOTATIONS */}
                      {section === "quotations" && (
                        <motion.div
                          key="sec-quotations"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.16 }}
                          className="space-y-3 text-left"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <FileText className="h-4 w-4 text-zinc-500" />
                              <h3 className="text-sm font-semibold">Quotations</h3>
                            </div>
                            <span className="font-mono text-[10px] text-zinc-500">
                              One-click invoice conversion
                            </span>
                          </div>
                          <div className="space-y-2">
                            {quotations.map((qt) => {
                              const isConverted = qt.status === "Converted";
                              return (
                                <div
                                  key={qt.code}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/90 bg-white p-3.5 dark:border-neutral-800 dark:bg-neutral-950"
                                >
                                  <div>
                                    <p className="font-mono text-xs font-semibold">
                                      {qt.code} · {qt.client}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-zinc-500">
                                      {formatINR(qt.amount)} (18% GST incl.)
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-3">
                                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                                      <span
                                        className={`h-1.5 w-1.5 rounded-full ${
                                          isConverted || qt.status === "Approved"
                                            ? "bg-emerald-500"
                                            : qt.status === "Sent"
                                            ? "bg-sky-500"
                                            : "bg-zinc-400"
                                        }`}
                                      />
                                      {qt.status}
                                    </span>
                                    {isConverted ? (
                                      <button
                                        type="button"
                                        onClick={() => setSection("invoices")}
                                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1 text-[10px] font-medium hover:border-black dark:border-neutral-700 dark:hover:border-white"
                                      >
                                        <Check className="h-3 w-3 text-emerald-500" />
                                        View {qt.convertedInvoice} →
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleConvertQuotation(qt.code)}
                                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-black px-2.5 py-1 text-[10px] font-medium text-white transition-opacity hover:opacity-85 dark:bg-white dark:text-black"
                                      >
                                        Convert → Invoice
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}

                      {/* INVOICES */}
                      {section === "invoices" && (
                        <motion.div
                          key="sec-invoices"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.16 }}
                          className="space-y-3 text-left"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Receipt className="h-4 w-4 text-zinc-500" />
                              <h3 className="text-sm font-semibold">GST Invoices</h3>
                            </div>
                            <span className="font-mono text-[10px] text-zinc-500">
                              Outstanding: {formatINR(pendingAmount)}
                            </span>
                          </div>
                          <div className="space-y-2">
                            {invoices.map((inv) => {
                              const balance = Math.max(0, inv.total - inv.paid);
                              return (
                                <div
                                  key={inv.code}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/90 bg-white p-3.5 dark:border-neutral-800 dark:bg-neutral-950"
                                >
                                  <div>
                                    <p className="font-mono text-xs font-semibold">
                                      {inv.code} · {inv.client}
                                    </p>
                                    <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                                      Total {formatINR(inv.total)} · Balance {formatINR(balance)}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-3">
                                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                                      <span
                                        className={`h-1.5 w-1.5 rounded-full ${
                                          inv.status === "Paid"
                                            ? "bg-emerald-500"
                                            : inv.status === "Partial"
                                            ? "bg-amber-500"
                                            : "bg-sky-500"
                                        }`}
                                      />
                                      {inv.status}
                                    </span>
                                    {inv.status !== "Paid" && (
                                      <button
                                        type="button"
                                        onClick={() => handleRecordPayment(inv.code)}
                                        className="cursor-pointer rounded-lg bg-black px-2.5 py-1 text-[10px] font-medium text-white hover:opacity-85 dark:bg-white dark:text-black"
                                      >
                                        Record Payment
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}

                      {/* PAYMENTS */}
                      {section === "payments" && (
                        <motion.div
                          key="sec-payments"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.16 }}
                          className="space-y-3 text-left"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <CreditCard className="h-4 w-4 text-zinc-500" />
                              <h3 className="text-sm font-semibold">Payment Receipts</h3>
                            </div>
                            <div className="flex items-center gap-1">
                              {(["All", "UPI", "Bank Transfer"] as const).map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setPaymentFilter(m)}
                                  className={`cursor-pointer rounded-full px-2.5 py-1 text-[10px] font-medium ${
                                    paymentFilter === m
                                      ? "bg-black text-white dark:bg-white dark:text-black"
                                      : "bg-zinc-100 text-zinc-600 dark:bg-neutral-900 dark:text-zinc-400"
                                  }`}
                                >
                                  {m}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="space-y-2">
                            {filteredPayments.map((p) => (
                              <div
                                key={p.ref}
                                className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/90 bg-white p-3.5 dark:border-neutral-800 dark:bg-neutral-950"
                              >
                                <div>
                                  <p className="font-mono text-xs font-semibold">
                                    {p.ref} · {p.invoice} ({p.client})
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-zinc-500">
                                    {p.method} · {p.date}
                                  </p>
                                </div>
                                <span className="font-mono text-xs font-bold">
                                  {formatINR(p.amount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </motion.div>
                      )}

                      {/* REPORTS */}
                      {section === "reports" && (
                        <motion.div
                          key="sec-reports"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.16 }}
                          className="space-y-3 text-left"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <BarChart3 className="h-4 w-4 text-zinc-500" />
                              <h3 className="text-sm font-semibold">Revenue &amp; Collections</h3>
                            </div>
                            <span className="font-mono text-[10px] text-zinc-500">
                              Click any month bar to inspect
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2.5">
                            <div className="rounded-xl border border-zinc-200/90 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-950">
                              <p className="font-mono text-[10px] uppercase text-zinc-500">
                                {activeBar.month} Billed
                              </p>
                              <p className="mt-1 font-mono text-sm font-bold">
                                {formatINR(activeBar.billed)}
                              </p>
                            </div>
                            <div className="rounded-xl border border-zinc-200/90 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-950">
                              <p className="font-mono text-[10px] uppercase text-zinc-500">
                                {activeBar.month} Collected
                              </p>
                              <p className="mt-1 font-mono text-sm font-bold">
                                {formatINR(activeBar.collected)}
                              </p>
                            </div>
                            <div className="rounded-xl border border-zinc-200/90 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-950">
                              <p className="font-mono text-[10px] uppercase text-zinc-500">
                                Efficiency
                              </p>
                              <p className="mt-1 font-mono text-sm font-bold">
                                {Math.round((activeBar.collected / activeBar.billed) * 100)}%
                              </p>
                            </div>
                          </div>

                          <div className="flex h-40 items-end gap-3 rounded-xl border border-zinc-200/90 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950">
                            {REPORT_BARS.map((b, idx) => {
                              const isSelected = idx === selectedBarIdx;
                              return (
                                <button
                                  key={b.month}
                                  type="button"
                                  onClick={() => setSelectedBarIdx(idx)}
                                  className="flex h-full flex-1 cursor-pointer flex-col items-center justify-end gap-1.5"
                                >
                                  <span className="font-mono text-[9px] text-zinc-500">
                                    ₹{(b.collected / 100000).toFixed(1)}L
                                  </span>
                                  <div className="flex w-full flex-1 items-end">
                                    <div
                                      style={{ height: `${b.pct}%` }}
                                      className={`w-full rounded-t-md transition-all ${
                                        isSelected
                                          ? "bg-black dark:bg-white"
                                          : "bg-zinc-300 hover:bg-zinc-500 dark:bg-neutral-800 dark:hover:bg-neutral-600"
                                      }`}
                                    />
                                  </div>
                                  <span
                                    className={`font-mono text-[10px] ${
                                      isSelected
                                        ? "font-bold text-black dark:text-white"
                                        : "text-zinc-500"
                                    }`}
                                  >
                                    {b.month}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Minimal live action toast inside the laptop screen */}
                  <AnimatePresence>
                    {toast && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        className="pointer-events-none absolute right-4 bottom-3 z-20 rounded-full bg-black px-3.5 py-1.5 font-mono text-[10px] font-medium text-white shadow-lg dark:bg-white dark:text-black"
                      >
                        {toast}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* Sleek Aluminum MacBook Base / Chin */}
            <div className="relative mx-auto h-3.5 w-full rounded-b-[14px] border-x border-b border-zinc-300/90 bg-gradient-to-b from-zinc-200 via-zinc-300 to-zinc-400 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.35)] sm:h-4 dark:border-zinc-700/80 dark:from-zinc-700 dark:via-zinc-800 dark:to-zinc-900 dark:shadow-[0_22px_50px_-10px_rgba(0,0,0,0.9)]">
              <div className="mx-auto h-1.5 w-20 rounded-b-md bg-zinc-400/80 sm:w-28 dark:bg-zinc-600/80" />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
