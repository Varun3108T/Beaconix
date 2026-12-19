"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { createClient } from "@/lib/supabase/client";
import ThemeToggle from "@/components/ThemeToggle";
import BeaconixLogo from "@/components/BeaconixLogo";
import CustomerCombobox from "@/components/CustomerCombobox";
import AiCustomerExtractBox from "@/components/ai/AiCustomerExtractBox";
import {
  InteractiveHoverButton,
  InteractiveHoverLink,
} from "@/components/ui/interactive-hover-button";
import EventCalendar01, {
  type CalendarEvent,
} from "@/components/ui/shadcn-studio-event-calendar-01";
import DayDetailsDrawer, {
  type DayDrawerJob,
} from "@/components/workspace/DayDetailsDrawer";
import ScrollStack, { ScrollStackItem } from "@/components/ui/ScrollStack";
import { Button as ActionButton } from "@/components/ui/button-1";
import { MiniCalendarDatePicker } from "@/components/ui/xevrion-mini-calendar";
import { SpotlightNavbar } from "@/components/ui/spotlight-navbar";
import { Check, Pencil, RefreshCw, Trash2 } from "lucide-react";

type Customer = {
  id: string;
  name: string;
  phone: string;
  status: "Active" | "Inactive";
  created_at?: string;
};

type JobStatus = "Pending" | "In Progress" | "Completed";

type Job = {
  id: string;
  title: string;
  customerId: string;
  status: JobStatus;
  dueDate: string;
  scheduledDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  created_at?: string;
  customer?: {
    id: string;
    name: string;
    phone: string;
  } | null;
};

type DbJob = {
  id: string;
  title: string;
  customer_id: string;
  status: JobStatus;
  due_date: string;
  scheduled_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  created_at: string;
  customers?: {
    id: string;
    name: string;
    phone: string;
  } | null;
};

const mapDbJobToJob = (row: DbJob): Job => ({
  id: row.id,
  title: row.title,
  customerId: row.customer_id,
  status: row.status,
  dueDate: row.due_date,
  scheduledDate: row.scheduled_date ?? null,
  startTime: row.start_time ?? null,
  endTime: row.end_time ?? null,
  created_at: row.created_at,
  customer: row.customers ?? null,
});

/**
 * Format a Date object as a local calendar date string (YYYY-MM-DD).
 * Uses local year, month, and day without UTC conversion to prevent timezone shifts.
 */
function getLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns today's local date in YYYY-MM-DD format.
 */
function getTodayLocalDate(): string {
  return getLocalDateString(new Date());
}

/**
 * Returns a local date N calendar days in the future in YYYY-MM-DD format.
 */
function getFutureLocalDate(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return getLocalDateString(d);
}

/**
 * Formats a 24-hour time string ("HH:MM" or "HH:MM:SS") into a 12-hour display string ("9:30 AM").
 */
function formatTimeDisplay(timeStr?: string | null): string {
  if (!timeStr) return "";
  const [hoursStr, minutesStr] = timeStr.split(":");
  const hours = parseInt(hoursStr, 10);
  const minutes = parseInt(minutesStr, 10);
  if (isNaN(hours) || isNaN(minutes)) return timeStr;
  const ampm = hours >= 12 ? "PM" : "AM";
  const formattedHours = hours % 12 === 0 ? 12 : hours % 12;
  const formattedMinutes = String(minutes).padStart(2, "0");
  return `${formattedHours}:${formattedMinutes} ${ampm}`;
}

export default function WorkspaceDashboard() {
  const router = useRouter();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<
    "overview" | "customers" | "jobs" | "calendar"
  >("overview");
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [userName, setUserName] = useState<string | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  // Job form states
  const [jobTitle, setJobTitle] = useState("");
  const [jobCustomerId, setJobCustomerId] = useState("");
  const [jobDueDate, setJobDueDate] = useState("");
  const [jobScheduledDate, setJobScheduledDate] = useState("");
  const [jobStartTime, setJobStartTime] = useState("");
  const [jobEndTime, setJobEndTime] = useState("");
  const [jobStatus, setJobStatus] = useState<JobStatus>("Pending");

  const [searchQuery, setSearchQuery] = useState("");
  const [customerStatusFilter, setCustomerStatusFilter] = useState<
    "All" | "Active" | "Inactive"
  >("All");
  const [customerPage, setCustomerPage] = useState(1);

  const [jobSearchQuery, setJobSearchQuery] = useState("");
  const [jobStatusFilter, setJobStatusFilter] = useState<
    "All" | "Overdue" | JobStatus
  >("All");
  const [jobPage, setJobPage] = useState(1);

  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(
    null
  );
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [selectedDrawerDate, setSelectedDrawerDate] = useState<Date | null>(null);
  const [drawerUpdatingJobId, setDrawerUpdatingJobId] = useState<string | null>(null);

  // Customer loading and error states
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(true);
  const [customerFetchError, setCustomerFetchError] = useState<string | null>(null);
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);
  const [customerActionError, setCustomerActionError] = useState<string | null>(null);
  const [deletingCustomerId, setDeletingCustomerId] = useState<string | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  // Job loading and error states
  const [isLoadingJobs, setIsLoadingJobs] = useState(true);
  const [jobFetchError, setJobFetchError] = useState<string | null>(null);
  const [isSavingJob, setIsSavingJob] = useState(false);
  const [jobActionError, setJobActionError] = useState<string | null>(null);
  const [deletingJobId, setDeletingJobId] = useState<string | null>(null);

  const isLoadingAnalytics = isLoadingCustomers || isLoadingJobs;

  // Real Dashboard Analytics derived from Supabase-backed state
  const analytics = useMemo(() => {
    const totalCustomers = customers.length;
    const activeCustomers = customers.filter((c) => c.status === "Active").length;
    const inactiveCustomers = customers.filter((c) => c.status === "Inactive").length;

    const totalJobs = jobs.length;
    const pendingJobs = jobs.filter((j) => j.status === "Pending").length;
    const inProgressJobs = jobs.filter((j) => j.status === "In Progress").length;
    const completedJobs = jobs.filter((j) => j.status === "Completed").length;

    const todayStr = getTodayLocalDate();
    const maxUpcomingStr = getFutureLocalDate(7);

    // Overdue jobs: due_date < today's local date, and status is not Completed
    const overdueJobs = jobs
      .filter((j) => j.status !== "Completed" && j.dueDate.trim() < todayStr)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    // Upcoming jobs: today <= due_date <= today + 7 days, and status is not Completed
    const upcomingJobs = jobs
      .filter((j) => {
        const d = j.dueDate.trim();
        return j.status !== "Completed" && d >= todayStr && d <= maxUpcomingStr;
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    // Job completion rate: (Completed jobs / Total jobs) * 100, safe against 0 jobs
    const completionRate =
      totalJobs > 0 ? Math.round((completedJobs / totalJobs) * 100) : 0;

    return {
      totalCustomers,
      activeCustomers,
      inactiveCustomers,
      totalJobs,
      pendingJobs,
      inProgressJobs,
      completedJobs,
      overdueJobs,
      upcomingJobs,
      completionRate,
      todayStr,
      maxUpcomingStr,
    };
  }, [customers, jobs]);

  // Map real scheduled/due Beaconix jobs into EventCalendar01 events
  const calendarEvents = useMemo<CalendarEvent[]>(() => {
    const list: CalendarEvent[] = [];
    for (const job of jobs) {
      const dateStr = (job.scheduledDate || job.dueDate || "").trim();
      const parts = dateStr.split("-").map(Number);
      if (parts.length < 3 || parts.some(Number.isNaN)) continue;
      const [year, month, day] = parts;

      const hasStartTime = Boolean(job.startTime && job.startTime.includes(":"));
      let start: Date;
      let end: Date;

      if (hasStartTime) {
        const [sh, sm] = job.startTime!.split(":").map(Number);
        start = new Date(year, month - 1, day, sh || 0, sm || 0, 0);
        if (job.endTime && job.endTime.includes(":")) {
          const [eh, em] = job.endTime.split(":").map(Number);
          end = new Date(year, month - 1, day, eh || 0, em || 0, 0);
          if (end <= start) {
            end = new Date(start.getTime() + 60 * 60 * 1000);
          }
        } else {
          end = new Date(start.getTime() + 60 * 60 * 1000);
        }
      } else {
        start = new Date(year, month - 1, day, 9, 0, 0);
        end = new Date(year, month - 1, day, 10, 0, 0);
      }

      const isOverdue =
        job.status !== "Completed" && Boolean(job.dueDate) && job.dueDate < analytics.todayStr;
      const color: CalendarEvent["color"] =
        job.status === "Completed"
          ? "holiday"
          : isOverdue
          ? "personal"
          : job.status === "In Progress"
          ? "business"
          : "family";

      const customerLabel = job.customer?.name ? ` · ${job.customer.name}` : "";
      list.push({
        id: job.id,
        title: `${job.title}${customerLabel}`,
        description: `Status: ${job.status} · Due: ${job.dueDate}`,
        start,
        end,
        allDay: !hasStartTime,
        color,
      });
    }
    return list;
  }, [jobs, analytics.todayStr]);

  const fetchCustomers = async () => {
    setIsLoadingCustomers(true);
    setCustomerFetchError(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("customers")
        .select("id, name, phone, status, created_at")
        .order("created_at", { ascending: true });

      if (error) {
        setCustomerFetchError("Unable to load customers. Please check your connection and retry.");
        console.error("Error fetching customers:", error.message);
      } else if (data) {
        setCustomers(data as Customer[]);
      }
    } catch (err) {
      setCustomerFetchError("An unexpected error occurred while loading customers.");
      console.error("Unexpected fetch error:", err);
    } finally {
      setIsLoadingCustomers(false);
    }
  };

  const fetchJobs = async () => {
    setIsLoadingJobs(true);
    setJobFetchError(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("jobs")
        .select("id, title, customer_id, status, due_date, scheduled_date, start_time, end_time, created_at, customers(id, name, phone)")
        .order("due_date", { ascending: true });

      if (error) {
        setJobFetchError("Unable to load jobs. Please check your connection and retry.");
        console.error("Error fetching jobs:", error.message);
      } else if (data) {
        setJobs((data as unknown as DbJob[]).map(mapDbJobToJob));
      }
    } catch (err) {
      setJobFetchError("An unexpected error occurred while loading jobs.");
      console.error("Unexpected job fetch error:", err);
    } finally {
      setIsLoadingJobs(false);
    }
  };

  useEffect(() => {
    const supabase = createClient();
    const fetchInitialData = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const name = user.user_metadata?.full_name || user.email || null;
        setUserName(name);
      }
      await Promise.all([fetchCustomers(), fetchJobs()]);
    };
    fetchInitialData();
  }, []);

  const handleCustomerSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCustomerActionError(null);

    const trimmedName = customerName.trim();
    const trimmedPhone = customerPhone.trim();

    if (!trimmedName || !trimmedPhone) {
      setCustomerActionError("Please enter both customer name and phone number.");
      return;
    }

    setIsSavingCustomer(true);
    const supabase = createClient();

    try {
      if (editingCustomerId !== null) {
        // UPDATE existing customer
        const { data, error } = await supabase
          .from("customers")
          .update({
            name: trimmedName,
            phone: trimmedPhone,
          })
          .eq("id", editingCustomerId)
          .select()
          .single();

        if (error) {
          setCustomerActionError(error.message || "Failed to update customer.");
        } else if (data) {
          const updatedCustomer = data as Customer;
          setCustomers((previousCustomers) =>
            previousCustomers.map((customer) =>
              customer.id === editingCustomerId ? updatedCustomer : customer
            )
          );
          // Sync customer info across jobs in state
          setJobs((previousJobs) =>
            previousJobs.map((job) =>
              job.customerId === editingCustomerId
                ? {
                    ...job,
                    customer: {
                      id: updatedCustomer.id,
                      name: updatedCustomer.name,
                      phone: updatedCustomer.phone,
                    },
                  }
                : job
            )
          );
          setEditingCustomerId(null);
          setCustomerName("");
          setCustomerPhone("");
        }
      } else {
        // CREATE new customer
        const { data, error } = await supabase
          .from("customers")
          .insert({
            name: trimmedName,
            phone: trimmedPhone,
            status: "Active",
          })
          .select()
          .single();

        if (error) {
          setCustomerActionError(error.message || "Failed to add customer.");
        } else if (data) {
          setCustomers((previousCustomers) => [
            ...previousCustomers,
            data as Customer,
          ]);
          setCustomerName("");
          setCustomerPhone("");
        }
      }
    } catch {
      setCustomerActionError("An unexpected error occurred while saving. Please try again.");
    } finally {
      setIsSavingCustomer(false);
    }
  };

  const handleStatusToggle = async (customer: Customer) => {
    if (updatingStatusId) return;
    const nextStatus = customer.status === "Active" ? "Inactive" : "Active";
    setUpdatingStatusId(customer.id);
    const supabase = createClient();
    try {
      const { data, error } = await supabase
        .from("customers")
        .update({ status: nextStatus })
        .eq("id", customer.id)
        .select()
        .single();

      if (error) {
        alert("Failed to update status: " + error.message);
      } else if (data) {
        setCustomers((previousCustomers) =>
          previousCustomers.map((item) =>
            item.id === customer.id ? (data as Customer) : item
          )
        );
      }
    } catch {
      alert("An unexpected error occurred while updating status.");
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleCustomerDelete = async (customer: Customer) => {
    if (deletingCustomerId) return;

    const hasLinkedJobs = jobs.some(
      (job) => job.customerId === customer.id
    );

    if (hasLinkedJobs) {
      alert(
        "This customer has existing jobs. Please delete or reassign those jobs before deleting the customer."
      );
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete ${customer.name}?`
    );

    if (!confirmed) return;

    setDeletingCustomerId(customer.id);
    const supabase = createClient();

    try {
      const { error } = await supabase
        .from("customers")
        .delete()
        .eq("id", customer.id);

      if (error) {
        if (error.code === "23503") {
          const detail = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
          if (detail.includes("quotation")) {
            alert(
              "Cannot delete customer because they have linked quotations. Financial records are preserved for audit history — mark the customer Inactive instead."
            );
          } else if (detail.includes("invoice")) {
            alert(
              "Cannot delete customer because they have linked invoices. Financial records are preserved for audit history — mark the customer Inactive instead."
            );
          } else {
            alert(
              "Cannot delete customer because they have linked jobs, quotations, or invoices."
            );
          }
        } else {
          alert("Failed to delete customer: " + error.message);
        }
      } else {
        setCustomers((previousCustomers) =>
          previousCustomers.filter((item) => item.id !== customer.id)
        );

        if (editingCustomerId === customer.id) {
          setEditingCustomerId(null);
          setCustomerName("");
          setCustomerPhone("");
          setCustomerActionError(null);
        }
      }
    } catch {
      alert("An unexpected error occurred while deleting customer.");
    } finally {
      setDeletingCustomerId(null);
    }
  };

  const DASHBOARD_PAGE_SIZE = 8;

  const filteredCustomers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return customers.filter((customer) => {
      if (
        customerStatusFilter !== "All" &&
        customer.status !== customerStatusFilter
      ) {
        return false;
      }
      if (!query) return true;
      return (
        customer.name.toLowerCase().includes(query) ||
        customer.phone.toLowerCase().includes(query)
      );
    });
  }, [customers, searchQuery, customerStatusFilter]);

  const totalCustomerPages = Math.max(
    1,
    Math.ceil(filteredCustomers.length / DASHBOARD_PAGE_SIZE)
  );
  const safeCustomerPage = Math.min(customerPage, totalCustomerPages);
  const paginatedCustomers = filteredCustomers.slice(
    (safeCustomerPage - 1) * DASHBOARD_PAGE_SIZE,
    safeCustomerPage * DASHBOARD_PAGE_SIZE
  );

  const filteredJobs = useMemo(() => {
    const q = jobSearchQuery.trim().toLowerCase();
    return jobs.filter((job) => {
      const isOverdue =
        job.status !== "Completed" && job.dueDate.trim() < analytics.todayStr;

      if (jobStatusFilter === "Overdue") {
        if (!isOverdue) return false;
      } else if (jobStatusFilter !== "All" && job.status !== jobStatusFilter) {
        return false;
      }

      if (!q) return true;
      const cust =
        job.customer ?? customers.find((item) => item.id === job.customerId);
      const custName = (cust?.name ?? "").toLowerCase();
      const custPhone = (cust?.phone ?? "").toLowerCase();
      return (
        job.title.toLowerCase().includes(q) ||
        custName.includes(q) ||
        custPhone.includes(q)
      );
    });
  }, [jobs, customers, jobSearchQuery, jobStatusFilter, analytics.todayStr]);

  const totalJobPages = Math.max(
    1,
    Math.ceil(filteredJobs.length / DASHBOARD_PAGE_SIZE)
  );
  const safeJobPage = Math.min(jobPage, totalJobPages);
  const paginatedJobs = filteredJobs.slice(
    (safeJobPage - 1) * DASHBOARD_PAGE_SIZE,
    safeJobPage * DASHBOARD_PAGE_SIZE
  );

  const handleJobSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setJobActionError(null);

    const trimmedTitle = jobTitle.trim();

    if (!trimmedTitle || !jobCustomerId || !jobDueDate) {
      setJobActionError("Please fill in all required job details (title, customer, and due date).");
      return;
    }

    // Validate that end_time is later than start_time when both are provided
    if (jobStartTime && jobEndTime && jobEndTime <= jobStartTime) {
      setJobActionError("End time must be later than start time.");
      return;
    }

    setIsSavingJob(true);
    const supabase = createClient();

    const scheduledDateVal = jobScheduledDate.trim() ? jobScheduledDate.trim() : null;
    const startTimeVal = jobStartTime.trim() ? jobStartTime.trim() : null;
    const endTimeVal = jobEndTime.trim() ? jobEndTime.trim() : null;

    try {
      if (editingJobId !== null) {
        // UPDATE existing job
        const { data, error } = await supabase
          .from("jobs")
          .update({
            title: trimmedTitle,
            customer_id: jobCustomerId,
            due_date: jobDueDate,
            status: jobStatus,
            scheduled_date: scheduledDateVal,
            start_time: startTimeVal,
            end_time: endTimeVal,
          })
          .eq("id", editingJobId)
          .select("id, title, customer_id, status, due_date, scheduled_date, start_time, end_time, created_at, customers(id, name, phone)")
          .single();

        if (error) {
          setJobActionError(error.message || "Failed to update job.");
        } else if (data) {
          const updatedJob = mapDbJobToJob(data as unknown as DbJob);
          setJobs((previousJobs) =>
            previousJobs
              .map((job) => (job.id === editingJobId ? updatedJob : job))
              .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
          );
          setEditingJobId(null);
          setJobTitle("");
          setJobCustomerId("");
          setJobDueDate("");
          setJobScheduledDate("");
          setJobStartTime("");
          setJobEndTime("");
          setJobStatus("Pending");
        }
      } else {
        // CREATE new job
        const { data, error } = await supabase
          .from("jobs")
          .insert({
            title: trimmedTitle,
            customer_id: jobCustomerId,
            due_date: jobDueDate,
            status: jobStatus,
            scheduled_date: scheduledDateVal,
            start_time: startTimeVal,
            end_time: endTimeVal,
          })
          .select("id, title, customer_id, status, due_date, scheduled_date, start_time, end_time, created_at, customers(id, name, phone)")
          .single();

        if (error) {
          setJobActionError(error.message || "Failed to add job.");
        } else if (data) {
          const newJob = mapDbJobToJob(data as unknown as DbJob);
          setJobs((previousJobs) =>
            [...previousJobs, newJob].sort((a, b) =>
              a.dueDate.localeCompare(b.dueDate)
            )
          );
          setJobTitle("");
          setJobCustomerId("");
          setJobDueDate("");
          setJobScheduledDate("");
          setJobStartTime("");
          setJobEndTime("");
          setJobStatus("Pending");
        }
      }
    } catch {
      setJobActionError("An unexpected error occurred while saving the job. Please try again.");
    } finally {
      setIsSavingJob(false);
    }
  };

  const handleJobDelete = async (job: Job) => {
    if (deletingJobId) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete ${job.title}?`
    );

    if (!confirmed) return;

    setDeletingJobId(job.id);
    const supabase = createClient();

    try {
      const { error } = await supabase
        .from("jobs")
        .delete()
        .eq("id", job.id);

      if (error) {
        alert("Failed to delete job: " + error.message);
      } else {
        setJobs((previousJobs) =>
          previousJobs.filter((item) => item.id !== job.id)
        );

        if (editingJobId === job.id) {
          setEditingJobId(null);
          setJobTitle("");
          setJobCustomerId("");
          setJobDueDate("");
          setJobScheduledDate("");
          setJobStartTime("");
          setJobEndTime("");
          setJobStatus("Pending");
          setJobActionError(null);
        }
      }
    } catch {
      alert("An unexpected error occurred while deleting job.");
    } finally {
      setDeletingJobId(null);
    }
  };

  // Select job for editing and scroll into view
  const handleSelectJobForEdit = (job: Job) => {
    setEditingJobId(job.id);
    setJobTitle(job.title);
    setJobCustomerId(job.customerId);
    setJobDueDate(job.dueDate);
    setJobStatus(job.status);
    setJobScheduledDate(job.scheduledDate ?? "");
    setJobStartTime(job.startTime ? job.startTime.slice(0, 5) : "");
    setJobEndTime(job.endTime ? job.endTime.slice(0, 5) : "");
    setJobActionError(null);

    setActiveSection("jobs");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Jobs scheduled or due on the date currently open in DayDetailsDrawer
  const selectedDrawerDateStr = selectedDrawerDate
    ? getLocalDateString(selectedDrawerDate)
    : null;

  const selectedDrawerJobs = useMemo<DayDrawerJob[]>(() => {
    if (!selectedDrawerDateStr) return [];
    const matching = jobs.filter((job) => {
      const sched = (job.scheduledDate || "").trim();
      const due = (job.dueDate || "").trim();
      return sched === selectedDrawerDateStr || (!sched && due === selectedDrawerDateStr) || due === selectedDrawerDateStr;
    });

    matching.sort((a, b) => {
      if (a.startTime && b.startTime) return a.startTime.localeCompare(b.startTime);
      if (a.startTime) return -1;
      if (b.startTime) return 1;
      return a.title.localeCompare(b.title);
    });

    return matching.map((job) => {
      const cust =
        job.customer ||
        customers.find((c) => c.id === job.customerId) ||
        null;
      return {
        id: job.id,
        title: job.title,
        customerId: job.customerId,
        status: job.status,
        dueDate: job.dueDate,
        scheduledDate: job.scheduledDate,
        startTime: job.startTime,
        endTime: job.endTime,
        customerName: cust?.name || "Unknown Customer",
        customerPhone: cust?.phone || null,
      };
    });
  }, [jobs, customers, selectedDrawerDateStr]);

  // Quick toggle completion status directly inside DayDetailsDrawer
  const handleDrawerToggleComplete = async (
    jobId: string,
    currentStatus: JobStatus
  ) => {
    const nextStatus: JobStatus =
      currentStatus === "Completed" ? "In Progress" : "Completed";
    setDrawerUpdatingJobId(jobId);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("jobs")
        .update({ status: nextStatus })
        .eq("id", jobId)
        .select("*, customers(id, name, phone)")
        .single();

      if (!error && data) {
        const mapped = mapDbJobToJob(data as DbJob);
        setJobs((prev) => prev.map((j) => (j.id === jobId ? mapped : j)));
      }
    } finally {
      setDrawerUpdatingJobId(null);
    }
  };

  // Click an event on EventCalendar01 to edit that job
  const handleCalendarEventSelect = (event: CalendarEvent) => {
    const matchedJob = jobs.find((j) => j.id === event.id);
    if (matchedJob) {
      handleSelectJobForEdit(matchedJob);
    }
  };

  // Click any day or time slot on EventCalendar01 to schedule a new job
  const handleCalendarEventCreate = (startTime: Date) => {
    const dateStr = getLocalDateString(startTime);
    const hours = String(startTime.getHours()).padStart(2, "0");
    const mins = String(startTime.getMinutes()).padStart(2, "0");
    const endDate = new Date(startTime.getTime() + 60 * 60 * 1000);
    const endHours = String(endDate.getHours()).padStart(2, "0");
    const endMins = String(endDate.getMinutes()).padStart(2, "0");

    setEditingJobId(null);
    setJobTitle("");
    setJobCustomerId("");
    setJobDueDate(dateStr);
    setJobScheduledDate(dateStr);
    setJobStartTime(`${hours}:${mins}`);
    setJobEndTime(`${endHours}:${endMins}`);
    setJobStatus("Pending");
    setJobActionError(null);

    setActiveSection("jobs");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleWorkspaceLogout = async () => {
    setIsLoggingOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } catch (error) {
      console.error("Error signing out:", error);
      setIsLoggingOut(false);
    }
  };

  const jumpToSection = (
    section: "overview" | "customers" | "jobs" | "calendar",
    _elementId?: string
  ) => {
    void _elementId;
    setActiveSection(section);
    setMobileSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const activeSectionLabel: Record<
    "overview" | "customers" | "jobs" | "calendar",
    string
  > = {
    overview: "Overview",
    customers: "Customers",
    jobs: "Jobs & Pipeline",
    calendar: "Schedule Calendar",
  };

  return (
    <div className="min-h-screen bg-[#fafafa] text-black lg:flex dark:bg-black dark:text-white">
      {/* Mobile Sidebar Backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Folk-Style Architectural Left Sidebar */}
      <aside
        aria-label="Workspace navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-zinc-200 bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:w-60 lg:shrink-0 lg:translate-x-0 dark:border-neutral-800 dark:bg-[#080808] ${
          mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Workspace Brand Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3.5 dark:border-neutral-800">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-sm font-semibold tracking-tight text-black dark:text-white"
          >
            <BeaconixLogo />
            <span className="flex flex-col leading-tight">
              <span className="font-brand text-[15px] font-bold tracking-[-0.03em]">
                Beaconix
              </span>
              <span className="max-w-[130px] truncate text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                {userName || "Workspace"}
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-black lg:hidden dark:hover:bg-neutral-900 dark:hover:text-white"
          >
            ✕
          </button>
        </div>

        {/* Sidebar Navigation Groups */}
        <div className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
          {/* Workspace Views */}
          <div>
            <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400 dark:text-zinc-500">
              Workspace
            </p>
            <div className="space-y-0.5">
              {(
                [
                  { id: "overview", label: "Overview", target: "workspace-overview", badge: null },
                  { id: "customers", label: "Customers", target: "workspace-customers", badge: analytics.totalCustomers },
                  { id: "jobs", label: "Jobs & Pipeline", target: "job-form-card", badge: analytics.totalJobs },
                  { id: "calendar", label: "Schedule Calendar", target: "workspace-calendar", badge: null },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => jumpToSection(item.id, item.target)}
                  className={`relative flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    activeSection === item.id
                      ? "text-white dark:text-black"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-black dark:text-zinc-400 dark:hover:bg-neutral-900 dark:hover:text-white"
                  }`}
                >
                  {activeSection === item.id && (
                    <motion.span
                      layoutId="workspace-sidebar-active-pill"
                      transition={{ type: "spring", duration: 0.32, bounce: 0 }}
                      className="absolute inset-0 rounded-lg bg-black dark:bg-white"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                  {item.badge !== null && (
                    <span
                      className={`relative z-10 rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                        activeSection === item.id
                          ? "bg-white/20 text-white dark:bg-black/15 dark:text-black"
                          : "bg-zinc-100 text-zinc-500 dark:bg-neutral-900 dark:text-zinc-400"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Quick Create */}
          <div>
            <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400 dark:text-zinc-500">
              Quick Create
            </p>
            <div className="space-y-1.5 px-1">
              <InteractiveHoverLink
                href="/quotations/new"
                text="New Quotation"
                className="w-full px-3 py-1.5 text-xs"
              />
              <InteractiveHoverLink
                href="/invoices/new"
                text="New Invoice"
                className="w-full px-3 py-1.5 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Sidebar Bottom Rail */}
        <div className="border-t border-zinc-200 p-3 dark:border-neutral-800">
          <Link
            href="/settings/business"
            className="mb-2 flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-black dark:text-zinc-400 dark:hover:bg-neutral-900 dark:hover:text-white"
          >
            <span>Business Settings</span>
            <span className="text-[10px] text-zinc-400">↗</span>
          </Link>
          <div className="flex items-center justify-between gap-2 px-1">
            <ThemeToggle />
            <InteractiveHoverButton
              type="button"
              onClick={handleWorkspaceLogout}
              disabled={isLoggingOut}
              text={isLoggingOut ? "Logging out..." : "Log Out"}
              className="flex-1 px-3 py-1.5 text-xs"
            />
          </div>
        </div>
      </aside>

      {/* Main Content Canvas */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Folk-Style Slim Top Canvas Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-zinc-200 bg-white/85 px-4 py-3 backdrop-blur-md sm:px-8 dark:border-neutral-800 dark:bg-black/85">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-black hover:bg-zinc-100 lg:hidden dark:border-neutral-800 dark:bg-neutral-950 dark:text-white dark:hover:bg-neutral-900"
            >
              ☰
            </button>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-medium text-zinc-400">Beaconix</span>
              <span className="text-zinc-300 dark:text-neutral-700">/</span>
              <span className="font-semibold text-black dark:text-white">
                {activeSectionLabel[activeSection]}
              </span>
            </div>
          </div>

          <SpotlightNavbar
            className="hidden max-w-full overflow-x-auto no-scrollbar md:flex"
            activeIndex={0}
            items={[
              { label: "Workspace", href: "/" },
              { label: "Quotations", href: "/quotations" },
              { label: "Invoices", href: "/invoices" },
              { label: "Payments", href: "/payments" },
              { label: "Reports & Analytics", href: "/reports" },
            ]}
            onItemClick={(item) => {
              if (item.href === "/") {
                jumpToSection("overview", "workspace-overview");
              } else {
                router.push(item.href);
              }
            }}
          />

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <InteractiveHoverLink
              href="/invoices/new"
              text="New Invoice"
              className="px-4 py-1.5 text-xs"
            />
          </div>
        </header>

        <main id="workspace-overview" className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
          {activeSection === "overview" && (
            <div className="space-y-8">
              {/* Minimalist Overview Header */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-500">
                    Overview
                  </p>
                  <h1 className="mt-1 text-2xl font-semibold tracking-tight text-black sm:text-3xl dark:text-white">
                    Welcome back{userName ? `, ${userName}` : ""}
                  </h1>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => jumpToSection("customers")}
                    className="cursor-pointer rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-zinc-400 hover:text-black dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-300 dark:hover:border-neutral-600 dark:hover:text-white"
                  >
                    + Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToSection("jobs")}
                    className="cursor-pointer rounded-lg bg-black px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                  >
                    + Job
                  </button>
                </div>
              </div>

              {(customerFetchError || jobFetchError) && (
                <div className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-xs text-zinc-700 dark:border-neutral-800 dark:bg-[#0d0d0d] dark:text-zinc-300">
                  <span>{customerFetchError || jobFetchError}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (customerFetchError) fetchCustomers();
                      if (jobFetchError) fetchJobs();
                    }}
                    className="cursor-pointer font-medium text-black underline underline-offset-4 dark:text-white"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Single-Strip Hairline KPI Bar (every metric clickable) */}
              <div className="grid grid-cols-2 divide-y divide-zinc-200/80 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-neutral-800/80 dark:border-neutral-800/80 dark:bg-[#0a0a0c]">
                {/* Metric 1: Completion */}
                <button
                  type="button"
                  onClick={() => {
                    setJobStatusFilter("Completed");
                    setJobPage(1);
                    jumpToSection("jobs");
                  }}
                  className="group cursor-pointer p-5 text-left transition hover:bg-zinc-50/80 dark:hover:bg-neutral-900/40"
                >
                  <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Completion
                  </p>
                  {isLoadingAnalytics ? (
                    <div className="mt-2.5 h-7 w-14 animate-pulse rounded bg-zinc-200 dark:bg-neutral-800" />
                  ) : (
                    <>
                      <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums tracking-tight text-black dark:text-white">
                        {analytics.completionRate}%
                      </p>
                      <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {analytics.completedJobs} / {analytics.totalJobs} done
                      </p>
                    </>
                  )}
                </button>

                {/* Metric 2: Overdue */}
                <button
                  type="button"
                  onClick={() => {
                    setJobStatusFilter("Overdue");
                    setJobPage(1);
                    jumpToSection("jobs");
                  }}
                  className="group cursor-pointer p-5 text-left transition hover:bg-zinc-50/80 dark:hover:bg-neutral-900/40"
                >
                  <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        analytics.overdueJobs.length > 0
                          ? "bg-rose-500"
                          : "bg-emerald-500"
                      }`}
                    />
                    Overdue
                  </p>
                  {isLoadingAnalytics ? (
                    <div className="mt-2.5 h-7 w-10 animate-pulse rounded bg-zinc-200 dark:bg-neutral-800" />
                  ) : (
                    <>
                      <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums tracking-tight text-black dark:text-white">
                        {analytics.overdueJobs.length}
                      </p>
                      <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {analytics.overdueJobs.length > 0
                          ? "Needs attention →"
                          : "All on schedule"}
                      </p>
                    </>
                  )}
                </button>

                {/* Metric 3: Due Next 7 Days */}
                <button
                  type="button"
                  onClick={() => jumpToSection("calendar")}
                  className="group cursor-pointer p-5 text-left transition hover:bg-zinc-50/80 dark:hover:bg-neutral-900/40"
                >
                  <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Next 7 Days
                  </p>
                  {isLoadingAnalytics ? (
                    <div className="mt-2.5 h-7 w-10 animate-pulse rounded bg-zinc-200 dark:bg-neutral-800" />
                  ) : (
                    <>
                      <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums tracking-tight text-black dark:text-white">
                        {analytics.upcomingJobs.length}
                      </p>
                      <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        Through {analytics.maxUpcomingStr}
                      </p>
                    </>
                  )}
                </button>

                {/* Metric 4: Active Customers */}
                <button
                  type="button"
                  onClick={() => {
                    setCustomerStatusFilter("Active");
                    setCustomerPage(1);
                    jumpToSection("customers");
                  }}
                  className="group cursor-pointer p-5 text-left transition hover:bg-zinc-50/80 dark:hover:bg-neutral-900/40"
                >
                  <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Active Clients
                  </p>
                  {isLoadingAnalytics ? (
                    <div className="mt-2.5 h-7 w-10 animate-pulse rounded bg-zinc-200 dark:bg-neutral-800" />
                  ) : (
                    <>
                      <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums tracking-tight text-black dark:text-white">
                        {analytics.activeCustomers}
                      </p>
                      <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {analytics.totalCustomers} total
                      </p>
                    </>
                  )}
                </button>
              </div>

              {/* 2 Focused Overview Panels */}
              <div className="grid items-start gap-6 lg:grid-cols-12">
                {/* Left: Needs Attention (Overdue + Upcoming with 1-click Complete) */}
                <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 sm:p-6 lg:col-span-7 dark:border-neutral-800/80 dark:bg-[#0a0a0c]">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-black dark:text-white">
                        Needs Attention
                      </h2>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {analytics.overdueJobs.length > 0
                          ? `${analytics.overdueJobs.length} overdue jobs waiting to be closed`
                          : "Upcoming scheduled work for the next 7 days"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setJobStatusFilter(
                          analytics.overdueJobs.length > 0 ? "Overdue" : "All"
                        );
                        setJobPage(1);
                        jumpToSection("jobs");
                      }}
                      className="cursor-pointer text-xs font-medium text-zinc-500 transition hover:text-black dark:text-zinc-400 dark:hover:text-white"
                    >
                      View all →
                    </button>
                  </div>

                  {isLoadingJobs ? (
                    <div className="space-y-2.5">
                      <div className="h-11 animate-pulse rounded-lg bg-zinc-100 dark:bg-neutral-900" />
                      <div className="h-11 animate-pulse rounded-lg bg-zinc-100 dark:bg-neutral-900" />
                      <div className="h-11 animate-pulse rounded-lg bg-zinc-100 dark:bg-neutral-900" />
                    </div>
                  ) : (analytics.overdueJobs.length > 0
                      ? analytics.overdueJobs
                      : analytics.upcomingJobs
                    ).length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-200 py-10 text-center text-xs text-zinc-500 dark:border-neutral-800 dark:text-zinc-400">
                      You&apos;re all caught up — no overdue or upcoming jobs.
                    </div>
                  ) : (
                    <ul className="divide-y divide-zinc-100 dark:divide-neutral-900">
                      {(analytics.overdueJobs.length > 0
                        ? analytics.overdueJobs
                        : analytics.upcomingJobs
                      )
                        .slice(0, 6)
                        .map((job) => {
                          const custName =
                            job.customer?.name ??
                            customers.find((c) => c.id === job.customerId)?.name ??
                            "Unknown customer";
                          const isOverdueItem = analytics.overdueJobs.length > 0;
                          const isUpdating = drawerUpdatingJobId === job.id;
                          return (
                            <li
                              key={job.id}
                              className="group flex items-center justify-between gap-3 py-3"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() =>
                                    handleDrawerToggleComplete(job.id, job.status)
                                  }
                                  title="Mark job completed"
                                  aria-label={`Mark ${job.title} as completed`}
                                  className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-300 text-transparent transition hover:border-black hover:text-black disabled:opacity-40 dark:border-neutral-700 dark:hover:border-white dark:hover:text-white"
                                >
                                  <Check className="h-3 w-3" />
                                </button>
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => handleSelectJobForEdit(job)}
                                    className="block max-w-full cursor-pointer truncate text-left text-xs font-medium text-black hover:underline dark:text-white"
                                  >
                                    {job.title}
                                  </button>
                                  <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                                    {custName}
                                  </p>
                                </div>
                              </div>
                              <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    isOverdueItem ? "bg-rose-500" : "bg-amber-500"
                                  }`}
                                />
                                {job.dueDate}
                              </span>
                            </li>
                          );
                        })}
                    </ul>
                  )}
                </div>

                {/* Right: Pipeline Summary + Recent Customers */}
                <div className="space-y-6 lg:col-span-5">
                  {/* Minimal Pipeline Breakdown */}
                  <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-neutral-800/80 dark:bg-[#0a0a0c]">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-black dark:text-white">
                        Pipeline
                      </h2>
                      <span className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                        {analytics.totalJobs} jobs
                      </span>
                    </div>

                    <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-neutral-900">
                      <div
                        className="h-full rounded-full bg-black transition-all duration-500 dark:bg-white"
                        style={{ width: `${analytics.completionRate}%` }}
                      />
                    </div>

                    <div className="mt-4 grid grid-cols-3 divide-x divide-zinc-100 text-center dark:divide-neutral-900">
                      {(
                        [
                          {
                            label: "Pending",
                            count: analytics.pendingJobs,
                            filter: "Pending" as const,
                            dot: "bg-amber-500",
                          },
                          {
                            label: "In Progress",
                            count: analytics.inProgressJobs,
                            filter: "In Progress" as const,
                            dot: "bg-zinc-500 dark:bg-zinc-400",
                          },
                          {
                            label: "Completed",
                            count: analytics.completedJobs,
                            filter: "Completed" as const,
                            dot: "bg-emerald-500",
                          },
                        ] as const
                      ).map((stage) => (
                        <button
                          key={stage.label}
                          type="button"
                          onClick={() => {
                            setJobStatusFilter(stage.filter);
                            setJobPage(1);
                            jumpToSection("jobs");
                          }}
                          className="cursor-pointer px-2 py-1 transition hover:opacity-75"
                        >
                          <p className="font-mono text-lg font-semibold tabular-nums text-black dark:text-white">
                            {stage.count}
                          </p>
                          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span className={`h-1.5 w-1.5 rounded-full ${stage.dot}`} />
                            {stage.label}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Minimal Recent Customers */}
                  <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-neutral-800/80 dark:bg-[#0a0a0c]">
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-black dark:text-white">
                        Recent Customers
                      </h2>
                      <button
                        type="button"
                        onClick={() => jumpToSection("customers")}
                        className="cursor-pointer text-xs font-medium text-zinc-500 transition hover:text-black dark:text-zinc-400 dark:hover:text-white"
                      >
                        All ({analytics.totalCustomers}) →
                      </button>
                    </div>
                    {isLoadingCustomers ? (
                      <div className="space-y-2">
                        <div className="h-9 animate-pulse rounded-lg bg-zinc-100 dark:bg-neutral-900" />
                        <div className="h-9 animate-pulse rounded-lg bg-zinc-100 dark:bg-neutral-900" />
                        <div className="h-9 animate-pulse rounded-lg bg-zinc-100 dark:bg-neutral-900" />
                      </div>
                    ) : customers.length === 0 ? (
                      <p className="py-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
                        No customers yet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-zinc-100 dark:divide-neutral-900">
                        {customers.slice(0, 5).map((customer) => (
                          <li
                            key={customer.id}
                            className="flex items-center justify-between gap-3 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-black dark:text-white">
                                {customer.name}
                              </p>
                              <p className="truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                                {customer.phone}
                              </p>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  customer.status === "Active"
                                    ? "bg-emerald-500"
                                    : "bg-zinc-400"
                                }`}
                              />
                              {customer.status}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SEPARATE CUSTOMERS VIEW */}
          {activeSection === "customers" && (
            <section id="workspace-customers" className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-neutral-800">
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                    Workspace · Customers
                  </p>
                  <h1 className="text-2xl font-semibold tracking-tight text-black sm:text-3xl dark:text-white">
                    Customers ({analytics.totalCustomers})
                  </h1>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    {analytics.activeCustomers} active · {analytics.inactiveCustomers} inactive
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => jumpToSection("overview")}
                  className="cursor-pointer rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-300 dark:hover:bg-neutral-900"
                >
                  ← Back to Overview
                </button>
              </div>

              <div className="grid items-start gap-6 lg:grid-cols-[360px_1fr]">
                {/* Add / Edit Customer Form Card */}
                <div className="saas-card rounded-xl border border-zinc-200 bg-white p-6 shadow-sm lg:sticky lg:top-20 dark:border-neutral-800 dark:bg-[#0d0d0d]">
            <h3 className="mb-4 text-lg font-semibold">
              {editingCustomerId !== null
                ? "Edit Customer"
                : "Add Customer"}
            </h3>

            {editingCustomerId === null && (
              <AiCustomerExtractBox
                disabled={isSavingCustomer}
                onApplyCustomer={(draft) => {
                  if (draft.name) setCustomerName(draft.name);
                  if (draft.phone) setCustomerPhone(draft.phone);
                }}
              />
            )}

            {/* Customer Form */}
            <form onSubmit={handleCustomerSubmit} className="space-y-4">
              {customerActionError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                >
                  {customerActionError}
                </div>
              )}

              <input
                type="text"
                placeholder="Customer name"
                value={customerName}
                disabled={isSavingCustomer}
                onChange={(event) =>
                  setCustomerName(event.target.value)
                }
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 outline-none focus:border-black dark:focus:border-white focus:ring-2 focus:ring-black/10 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
              />

              <input
                type="tel"
                placeholder="Phone number"
                value={customerPhone}
                disabled={isSavingCustomer}
                onChange={(event) =>
                  setCustomerPhone(event.target.value)
                }
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 outline-none focus:border-black dark:focus:border-white focus:ring-2 focus:ring-black/10 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
              />

              <div className="flex flex-wrap gap-2">
                <InteractiveHoverButton
                  type="submit"
                  disabled={isSavingCustomer}
                  text={
                    isSavingCustomer
                      ? editingCustomerId !== null
                        ? "Updating..."
                        : "Adding..."
                      : editingCustomerId !== null
                      ? "Update Customer"
                      : "Add Customer"
                  }
                  className="px-5 py-2 text-sm"
                />

                {editingCustomerId !== null && (
                  <button
                    type="button"
                    disabled={isSavingCustomer}
                    onClick={() => {
                      setEditingCustomerId(null);
                      setCustomerName("");
                      setCustomerPhone("");
                      setCustomerActionError(null);
                    }}
                    className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:bg-neutral-800"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
                </div>

                {/* Customers Directory Card */}
                <div className="saas-card rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
              <h4 className="mb-3 font-semibold">
                Customers ({filteredCustomers.length})
              </h4>

              {/* Status Filter Pills */}
              <div className="mb-3 flex flex-wrap gap-1.5">
                {(
                  [
                    { label: `All (${customers.length})`, value: "All" },
                    {
                      label: `Active (${analytics.activeCustomers})`,
                      value: "Active",
                    },
                    {
                      label: `Inactive (${analytics.inactiveCustomers})`,
                      value: "Inactive",
                    },
                  ] as const
                ).map((pill) => {
                  const active = customerStatusFilter === pill.value;
                  return (
                    <button
                      key={pill.value}
                      type="button"
                      onClick={() => {
                        setCustomerStatusFilter(pill.value);
                        setCustomerPage(1);
                      }}
                      className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-black dark:bg-white dark:text-black text-white"
                          : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-neutral-900 dark:text-slate-300 dark:hover:bg-neutral-800"
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              {/* Search Input */}
              <input
                type="text"
                aria-label="Search customers by name or phone"
                placeholder="Search by name or phone..."
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setCustomerPage(1);
                }}
                className="mb-3 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white focus:ring-2 focus:ring-black/10 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
              />

              {(searchQuery || customerStatusFilter !== "All") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setCustomerStatusFilter("All");
                    setCustomerPage(1);
                  }}
                  className="mb-3 text-sm text-zinc-900 hover:text-black dark:text-white dark:hover:text-zinc-300"
                >
                  Reset filters
                </button>
              )}

              {/* Loading, Error, Empty and Search Results */}
              {isLoadingCustomers ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Loading customers...
                </p>
              ) : customerFetchError ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
                  <p>{customerFetchError}</p>
                  <button
                    type="button"
                    onClick={fetchCustomers}
                    className="mt-2 font-medium underline hover:no-underline"
                  >
                    Retry
                  </button>
                </div>
              ) : customers.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  No customers added yet.
                </p>
              ) : filteredCustomers.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  No matching customers found.
                </p>
              ) : (
                <>
                  <div className="h-[460px]">
                    <ScrollStack
                      innerClassName="px-1"
                      itemDistance={28}
                      itemStackDistance={12}
                      stackPosition={10}
                      itemScale={0.035}
                      baseScale={0.86}
                      dimAmount={0.18}
                      holdDistance={60}
                    >
                      {paginatedCustomers.map((customer) => {
                        const isDeletingThis = deletingCustomerId === customer.id;
                        const isUpdatingThis = updatingStatusId === customer.id;
                        const isBusy = isDeletingThis || isUpdatingThis || isSavingCustomer;

                        return (
                          <ScrollStackItem
                            key={customer.id}
                            itemClassName="saas-card action-card !h-auto min-h-[152px] flex flex-col justify-between !rounded-xl border border-zinc-200 !p-5 dark:border-[#3f3f46]"
                          >
                            <div>
                              {/* Name and Status */}
                              <div className="flex items-start justify-between gap-3">
                                <p className="font-semibold leading-snug text-black dark:text-white">
                                  {customer.name}
                                </p>

                                <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-zinc-900 dark:text-zinc-100">
                                  <span
                                    aria-hidden="true"
                                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                      customer.status === "Active"
                                        ? "bg-emerald-500"
                                        : "bg-zinc-400 dark:bg-zinc-500"
                                    }`}
                                  />
                                  {customer.status}
                                </span>
                              </div>

                              {/* Phone */}
                              <p className="mt-1.5 text-sm text-zinc-500 dark:text-slate-300">
                                {customer.phone}
                              </p>
                            </div>

                            {/* Action Buttons */}
                            <div className="card-actions mt-4 flex items-center justify-between gap-2 border-t border-zinc-200/80 pt-3.5 dark:border-zinc-800">
                              <div className="flex items-center gap-2">
                                <ActionButton
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setEditingCustomerId(customer.id);
                                    setCustomerName(customer.name);
                                    setCustomerPhone(customer.phone);
                                    setCustomerActionError(null);
                                  }}
                                  className="h-8 border-zinc-200 bg-zinc-50 px-2.5 text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700/80 dark:bg-zinc-800/80 dark:text-zinc-100 dark:hover:bg-zinc-700/80"
                                >
                                  <Pencil />
                                  Edit
                                </ActionButton>

                                <ActionButton
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  title="Change customer status"
                                  disabled={isBusy}
                                  onClick={() => handleStatusToggle(customer)}
                                  className="h-8 border-zinc-200 bg-transparent px-2.5 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700/80 dark:bg-transparent dark:text-zinc-200 dark:hover:bg-zinc-800"
                                >
                                  <RefreshCw className={isUpdatingThis ? "animate-spin" : undefined} />
                                  {isUpdatingThis ? "Updating..." : "Status"}
                                </ActionButton>
                              </div>

                              <ActionButton
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => handleCustomerDelete(customer)}
                                className="h-8 border-red-200/80 bg-red-50/60 px-2.5 text-red-600 hover:bg-red-100/80 hover:text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                              >
                                <Trash2 />
                                {isDeletingThis ? "Deleting..." : "Delete"}
                              </ActionButton>
                            </div>
                          </ScrollStackItem>
                        );
                      })}
                    </ScrollStack>
                  </div>

                  {filteredCustomers.length > DASHBOARD_PAGE_SIZE && (
                    <div className="mt-4 flex items-center justify-between border-t border-zinc-200 pt-3 text-xs text-zinc-600 dark:border-[#3f3f46] dark:text-zinc-400">
                      <span>
                        {(safeCustomerPage - 1) * DASHBOARD_PAGE_SIZE + 1}–
                        {Math.min(
                          safeCustomerPage * DASHBOARD_PAGE_SIZE,
                          filteredCustomers.length
                        )}{" "}
                        of {filteredCustomers.length}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safeCustomerPage <= 1}
                          onClick={() => setCustomerPage(safeCustomerPage - 1)}
                          className="rounded-md border border-zinc-300 px-2.5 py-1 font-medium hover:bg-zinc-100 disabled:opacity-40 dark:border-neutral-700 dark:hover:bg-neutral-900"
                        >
                          Prev
                        </button>
                        <span>
                          {safeCustomerPage}/{totalCustomerPages}
                        </span>
                        <button
                          type="button"
                          disabled={safeCustomerPage >= totalCustomerPages}
                          onClick={() => setCustomerPage(safeCustomerPage + 1)}
                          className="rounded-md border border-zinc-300 px-2.5 py-1 font-medium hover:bg-zinc-100 disabled:opacity-40 dark:border-neutral-700 dark:hover:bg-neutral-900"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
                </div>
              </div>
            </section>
          )}

          {/* SEPARATE JOBS & PIPELINE VIEW */}
          {activeSection === "jobs" && (
            <section id="job-form-card" className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-neutral-800">
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                    Workspace · Jobs &amp; Pipeline
                  </p>
                  <h1 className="text-2xl font-semibold tracking-tight text-black sm:text-3xl dark:text-white">
                    Jobs &amp; Pipeline ({analytics.totalJobs})
                  </h1>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    {analytics.overdueJobs.length} overdue · {analytics.pendingJobs} pending · {analytics.inProgressJobs} in progress · {analytics.completedJobs} completed
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => jumpToSection("calendar")}
                    className="cursor-pointer rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-300 dark:hover:bg-neutral-900"
                  >
                    Open Calendar
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToSection("overview")}
                    className="cursor-pointer rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-300 dark:hover:bg-neutral-900"
                  >
                    ← Back to Overview
                  </button>
                </div>
              </div>

              <div className="grid items-start gap-6 lg:grid-cols-[380px_1fr]">
                {/* Add / Edit Job Form Card */}
                <div className="saas-card rounded-xl border border-zinc-200 bg-white p-6 shadow-sm lg:sticky lg:top-20 dark:border-neutral-800 dark:bg-[#0d0d0d]">
            <h3 className="mb-4 text-lg font-semibold">
              {editingJobId !== null ? "Edit Job" : "Add Job"}
            </h3>

            <form onSubmit={handleJobSubmit} className="space-y-4">
              {jobActionError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                >
                  {jobActionError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Job Title *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Electrical Inspection"
                  value={jobTitle}
                  disabled={isSavingJob}
                  onChange={(event) => setJobTitle(event.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 outline-none focus:border-black dark:focus:border-white focus:ring-2 focus:ring-black/10 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="job-customer"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Customer *
                </label>
                <CustomerCombobox
                  id="job-customer"
                  customers={customers}
                  value={jobCustomerId}
                  disabled={isSavingJob}
                  onChange={setJobCustomerId}
                  placeholder="Search customer by name or phone..."
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Due Date *
                </label>
                <MiniCalendarDatePicker
                  value={jobDueDate}
                  disabled={isSavingJob}
                  onChange={setJobDueDate}
                  placeholder="Select due date"
                />
              </div>

              {/* Scheduling Fields (Phase 6) */}
              <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 dark:border-[#3f3f46] dark:bg-[#121212]">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                    Schedule Job (Optional)
                  </span>
                  {jobScheduledDate && (
                    <button
                      type="button"
                      onClick={() => {
                        setJobScheduledDate("");
                        setJobStartTime("");
                        setJobEndTime("");
                      }}
                      className="text-xs text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-slate-200"
                    >
                      Clear Schedule
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-slate-300">
                      Scheduled Date
                    </label>
                    <MiniCalendarDatePicker
                      value={jobScheduledDate}
                      disabled={isSavingJob}
                      onChange={setJobScheduledDate}
                      placeholder="Select scheduled date"
                      allowClear
                      compact
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-slate-300">
                        Start Time
                      </label>
                      <input
                        type="time"
                        value={jobStartTime}
                        disabled={isSavingJob}
                        onChange={(event) => setJobStartTime(event.target.value)}
                        className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-black dark:focus:border-white focus:ring-2 focus:ring-black/10 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:[color-scheme:dark]"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-slate-300">
                        End Time
                      </label>
                      <input
                        type="time"
                        value={jobEndTime}
                        disabled={isSavingJob}
                        onChange={(event) => setJobEndTime(event.target.value)}
                        className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-black dark:focus:border-white focus:ring-2 focus:ring-black/10 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:[color-scheme:dark]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Status
                </label>
                <select
                  value={jobStatus}
                  disabled={isSavingJob}
                  onChange={(event) =>
                    setJobStatus(
                      event.target.value as JobStatus
                    )
                  }
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-700 outline-none focus:border-black dark:focus:border-white disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                >
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={isSavingJob}
                  className="rounded-lg bg-black px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200 disabled:opacity-60"
                >
                  {isSavingJob
                    ? editingJobId !== null
                      ? "Updating..."
                      : "Adding..."
                    : editingJobId !== null
                    ? "Update Job"
                    : "Add Job"}
                </button>

                {editingJobId !== null && (
                  <button
                    type="button"
                    disabled={isSavingJob}
                    onClick={() => {
                      setEditingJobId(null);
                      setJobTitle("");
                      setJobCustomerId("");
                      setJobDueDate("");
                      setJobScheduledDate("");
                      setJobStartTime("");
                      setJobEndTime("");
                      setJobStatus("Pending");
                      setJobActionError(null);
                    }}
                    className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:bg-neutral-800"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
                </div>

                {/* Jobs List Card */}
                <div className="saas-card rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
              <h4 className="mb-3 font-semibold">
                Jobs ({filteredJobs.length})
              </h4>

              {/* Job Status Filter Pills */}
              <div className="mb-3 flex flex-wrap gap-1.5">
                {(
                  [
                    { label: `All (${jobs.length})`, value: "All" },
                    {
                      label: `Overdue (${analytics.overdueJobs.length})`,
                      value: "Overdue",
                    },
                    {
                      label: `Pending (${analytics.pendingJobs})`,
                      value: "Pending",
                    },
                    {
                      label: `In Progress (${analytics.inProgressJobs})`,
                      value: "In Progress",
                    },
                    {
                      label: `Completed (${analytics.completedJobs})`,
                      value: "Completed",
                    },
                  ] as const
                ).map((pill) => {
                  const active = jobStatusFilter === pill.value;
                  return (
                    <button
                      key={pill.value}
                      type="button"
                      onClick={() => {
                        setJobStatusFilter(pill.value);
                        setJobPage(1);
                      }}
                      className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-black dark:bg-white dark:text-black text-white"
                          : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-neutral-900 dark:text-slate-300 dark:hover:bg-neutral-800"
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              {/* Job Search Input */}
              <input
                type="text"
                aria-label="Search jobs by title or customer"
                placeholder="Search job title or customer..."
                value={jobSearchQuery}
                onChange={(event) => {
                  setJobSearchQuery(event.target.value);
                  setJobPage(1);
                }}
                className="mb-3 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-black dark:focus:border-white focus:ring-2 focus:ring-black/10 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
              />

              {(jobSearchQuery || jobStatusFilter !== "All") && (
                <button
                  type="button"
                  onClick={() => {
                    setJobSearchQuery("");
                    setJobStatusFilter("All");
                    setJobPage(1);
                  }}
                  className="mb-3 text-sm text-zinc-900 hover:text-black dark:text-white dark:hover:text-zinc-300"
                >
                  Reset job filters
                </button>
              )}

              {isLoadingJobs ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Loading jobs...
                </p>
              ) : jobFetchError ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
                  <p>{jobFetchError}</p>
                  <button
                    type="button"
                    onClick={fetchJobs}
                    className="mt-2 font-medium underline hover:no-underline"
                  >
                    Retry
                  </button>
                </div>
              ) : jobs.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  No jobs added yet.
                </p>
              ) : filteredJobs.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  No matching jobs found.
                </p>
              ) : (
                <>
                  <div className="h-[490px]">
                    <ScrollStack
                      innerClassName="px-1"
                      itemDistance={28}
                      itemStackDistance={12}
                      stackPosition={10}
                      itemScale={0.035}
                      baseScale={0.86}
                      dimAmount={0.18}
                      holdDistance={60}
                    >
                      {paginatedJobs.map((job) => {
                        const customerName =
                          job.customer?.name ??
                          customers.find((item) => item.id === job.customerId)?.name ??
                          "Unknown customer";
                        const isDeletingThis = deletingJobId === job.id;
                        const isBusy = isDeletingThis || isSavingJob;
                        const isOverdue =
                          job.status !== "Completed" &&
                          job.dueDate.trim() < analytics.todayStr;
                        const isUpcoming =
                          job.status !== "Completed" &&
                          job.dueDate.trim() >= analytics.todayStr &&
                          job.dueDate.trim() <= analytics.maxUpcomingStr;

                        return (
                          <ScrollStackItem
                            key={job.id}
                            itemClassName={`saas-card action-card !h-auto min-h-[172px] flex flex-col justify-between !rounded-xl border !p-5 ${
                              isOverdue
                                ? "border-red-300 dark:border-red-900/60"
                                : "border-zinc-200 dark:border-[#3f3f46]"
                            }`}
                          >
                            <div>
                              <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <h5 className="truncate text-base font-semibold text-black dark:text-white">
                                  {job.title}
                                </h5>
                                {isOverdue && (
                                  <span className="mt-1 inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] font-medium text-zinc-900 dark:text-zinc-100">
                                    <span
                                      aria-hidden="true"
                                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500"
                                    />
                                    <span>Overdue</span>
                                  </span>
                                )}
                              </div>

                              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium tracking-wide text-zinc-900 dark:text-zinc-100">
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

                            <p className="mt-2 text-sm text-zinc-600 dark:text-slate-300">
                              Customer: {customerName}
                            </p>

                            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
                              <span>Due: {job.dueDate}</span>
                              {isUpcoming && (
                                <span className="rounded bg-zinc-200 px-1.5 py-0.5 text-xs font-medium text-black dark:bg-neutral-800 dark:text-white">
                                  {job.dueDate === analytics.todayStr
                                    ? "Due Today"
                                    : "Due Soon"}
                                </span>
                              )}
                            </p>

                            {/* Scheduled info badge if set */}
                            {job.scheduledDate && (
                              <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-black dark:bg-neutral-900/50 dark:text-zinc-100">
                                <span>Scheduled:</span>
                                <span>{job.scheduledDate}</span>
                                {job.startTime && (
                                  <span>
                                    @ {formatTimeDisplay(job.startTime)}
                                    {job.endTime ? ` - ${formatTimeDisplay(job.endTime)}` : ""}
                                  </span>
                                )}
                              </p>
                            )}

                            </div>

                            <div className="card-actions mt-4 flex items-center justify-between gap-2 border-t border-zinc-200/80 pt-3.5 dark:border-zinc-800">
                              <ActionButton
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => handleSelectJobForEdit(job)}
                                className="h-8 border-zinc-200 bg-zinc-50 px-2.5 text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700/80 dark:bg-zinc-800/80 dark:text-zinc-100 dark:hover:bg-zinc-700/80"
                              >
                                <Pencil />
                                Edit
                              </ActionButton>

                              <ActionButton
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => handleJobDelete(job)}
                                className="h-8 border-red-200/80 bg-red-50/60 px-2.5 text-red-600 hover:bg-red-100/80 hover:text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                              >
                                <Trash2 />
                                {isDeletingThis ? "Deleting..." : "Delete"}
                              </ActionButton>
                            </div>
                          </ScrollStackItem>
                        );
                      })}
                    </ScrollStack>
                  </div>

                  {filteredJobs.length > DASHBOARD_PAGE_SIZE && (
                    <div className="mt-4 flex items-center justify-between border-t border-zinc-200 pt-3 text-xs text-zinc-600 dark:border-[#3f3f46] dark:text-zinc-400">
                      <span>
                        {(safeJobPage - 1) * DASHBOARD_PAGE_SIZE + 1}–
                        {Math.min(
                          safeJobPage * DASHBOARD_PAGE_SIZE,
                          filteredJobs.length
                        )}{" "}
                        of {filteredJobs.length}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safeJobPage <= 1}
                          onClick={() => setJobPage(safeJobPage - 1)}
                          className="rounded-md border border-zinc-300 px-2.5 py-1 font-medium hover:bg-zinc-100 disabled:opacity-40 dark:border-neutral-700 dark:hover:bg-neutral-900"
                        >
                          Prev
                        </button>
                        <span>
                          {safeJobPage}/{totalJobPages}
                        </span>
                        <button
                          type="button"
                          disabled={safeJobPage >= totalJobPages}
                          onClick={() => setJobPage(safeJobPage + 1)}
                          className="rounded-md border border-zinc-300 px-2.5 py-1 font-medium hover:bg-zinc-100 disabled:opacity-40 dark:border-neutral-700 dark:hover:bg-neutral-900"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
                </div>
              </div>
            </section>
          )}

        {/* SEPARATE SCHEDULE CALENDAR VIEW (Month / Week / Day views) */}
        {activeSection === "calendar" && (
        <section id="workspace-calendar" className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-neutral-800">
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                Workspace · Schedule Calendar
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-black sm:text-3xl dark:text-white">
                Job Schedule Calendar
              </h1>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Switch between Month (M), Week (W), and Day (D) views. Click any job to edit or any time slot to schedule.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> Pending
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-violet-500" /> In Progress
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Completed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-500" /> Overdue
              </span>
              <button
                type="button"
                onClick={() => jumpToSection("overview")}
                className="ml-2 cursor-pointer rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-neutral-800 dark:bg-neutral-950 dark:text-zinc-300 dark:hover:bg-neutral-900"
              >
                ← Back to Overview
              </button>
            </div>
          </div>

          <EventCalendar01
            events={calendarEvents}
            initialView="month"
            onEventSelect={handleCalendarEventSelect}
            onEventCreate={handleCalendarEventCreate}
            onDateSelect={(date) => setSelectedDrawerDate(date)}
          />
        </section>
        )}

        {/* Smooth Slide-Over Day Details Drawer */}
        <DayDetailsDrawer
          selectedDate={selectedDrawerDate}
          dateStr={selectedDrawerDateStr}
          todayStr={analytics.todayStr}
          jobs={selectedDrawerJobs}
          onClose={() => setSelectedDrawerDate(null)}
          onEditJob={(jobId) => {
            const matched = jobs.find((j) => j.id === jobId);
            setSelectedDrawerDate(null);
            if (matched) handleSelectJobForEdit(matched);
          }}
          onScheduleNewJob={(date) => {
            setSelectedDrawerDate(null);
            const startTime = new Date(date);
            startTime.setHours(9, 0, 0, 0);
            handleCalendarEventCreate(startTime);
          }}
          onToggleComplete={handleDrawerToggleComplete}
          updatingJobId={drawerUpdatingJobId}
        />
      </main>
      </div>
    </div>
  );
}
