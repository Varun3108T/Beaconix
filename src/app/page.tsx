"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ThemeToggle from "@/components/ThemeToggle";
import CustomerCombobox from "@/components/CustomerCombobox";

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

/**
 * Formats an ISO date string (YYYY-MM-DD) into a friendly date display string.
 */
function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-").map(Number);
  if (parts.length < 3) return dateStr;
  const [year, month, day] = parts;
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export default function Home() {
  const router = useRouter();
  const [userName, setUserName] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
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

  // Calendar states
  const [calendarYear, setCalendarYear] = useState(() => new Date().getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(() => new Date().getMonth());
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() => getTodayLocalDate());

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

  // Group scheduled jobs by scheduled_date for the interactive calendar and daily agenda
  const jobsByDate = useMemo(() => {
    const map: Record<string, Job[]> = {};
    for (const job of jobs) {
      if (job.scheduledDate) {
        const d = job.scheduledDate.trim();
        if (!map[d]) {
          map[d] = [];
        }
        map[d].push(job);
      }
    }

    // Sort jobs on each date by start_time ascending (nulls last)
    for (const date in map) {
      map[date].sort((a, b) => {
        if (a.startTime && b.startTime) {
          return a.startTime.localeCompare(b.startTime);
        }
        if (a.startTime) return -1;
        if (b.startTime) return 1;
        return a.title.localeCompare(b.title);
      });
    }
    return map;
  }, [jobs]);

  // Compute calendar cells for the active month view
  const calendarGrid = useMemo(() => {
    const firstDayOfWeek = new Date(calendarYear, calendarMonth, 1).getDay(); // 0 = Sun
    const daysInCurrentMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(calendarYear, calendarMonth, 0).getDate();

    const cells: Array<{
      dateStr: string;
      dayNum: number;
      isCurrentMonth: boolean;
    }> = [];

    // Trailing days from previous month
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      const prevDate = new Date(calendarYear, calendarMonth - 1, day);
      cells.push({
        dateStr: getLocalDateString(prevDate),
        dayNum: day,
        isCurrentMonth: false,
      });
    }

    // Days in current month
    for (let day = 1; day <= daysInCurrentMonth; day++) {
      const currDate = new Date(calendarYear, calendarMonth, day);
      cells.push({
        dateStr: getLocalDateString(currDate),
        dayNum: day,
        isCurrentMonth: true,
      });
    }

    // Leading days from next month to complete the grid rows
    const remainder = cells.length % 7;
    if (remainder > 0) {
      const needed = 7 - remainder;
      for (let day = 1; day <= needed; day++) {
        const nextDate = new Date(calendarYear, calendarMonth + 1, day);
        cells.push({
          dateStr: getLocalDateString(nextDate),
          dayNum: day,
          isCurrentMonth: false,
        });
      }
    }

    return cells;
  }, [calendarYear, calendarMonth]);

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

  const handleLogout = async () => {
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

  // Calendar navigation handlers
  const handlePrevMonth = () => {
    if (calendarMonth === 0) {
      setCalendarMonth(11);
      setCalendarYear((y) => y - 1);
    } else {
      setCalendarMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calendarMonth === 11) {
      setCalendarMonth(0);
      setCalendarYear((y) => y + 1);
    } else {
      setCalendarMonth((m) => m + 1);
    }
  };

  const handleTodayClick = () => {
    const today = new Date();
    setCalendarYear(today.getFullYear());
    setCalendarMonth(today.getMonth());
    setSelectedCalendarDate(getTodayLocalDate());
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

    const formElement = document.getElementById("job-form-card");
    formElement?.scrollIntoView({ behavior: "smooth" });
  };

  // Prefill scheduled date from calendar and scroll to job form
  const handleScheduleForDate = (dateStr: string) => {
    setSelectedCalendarDate(dateStr);
    setEditingJobId(null);
    setJobTitle("");
    setJobCustomerId("");
    setJobDueDate("");
    setJobScheduledDate(dateStr);
    setJobStartTime("");
    setJobEndTime("");
    setJobStatus("Pending");
    setJobActionError(null);

    const formElement = document.getElementById("job-form-card");
    formElement?.scrollIntoView({ behavior: "smooth" });
  };

  const selectedDateJobs = jobsByDate[selectedCalendarDate] || [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#09090b] dark:text-[#f4f4f5]">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-8 dark:border-[#303036] dark:bg-[#111113]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6">
            <h1 className="text-2xl font-bold tracking-tight text-blue-700 dark:text-blue-500">
              Beaconix
            </h1>

            <nav aria-label="Primary navigation" className="flex items-center gap-1">
              <Link
                href="/"
                className="rounded-lg bg-blue-50 px-3 py-1.5 text-sm font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
              >
                Dashboard
              </Link>
              <Link
                href="/quotations"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#27272a] dark:hover:text-white"
              >
                Quotations
              </Link>
              <Link
                href="/invoices"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#27272a] dark:hover:text-white"
              >
                Invoices
              </Link>
              <Link
                href="/payments"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#27272a] dark:hover:text-white"
              >
                Payments
              </Link>
              <Link
                href="/reports"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#27272a] dark:hover:text-white"
              >
                Reports
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {userName && (
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Hi, {userName}
              </span>
            )}

            <span className="hidden text-sm text-slate-500 sm:inline">
              Grow with clarity.
            </span>

            <ThemeToggle />

            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:hover:bg-[#3f3f46]"
            >
              {isLoggingOut ? "Logging out..." : "Log Out"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-8 py-16">
        <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-blue-600">
          Business management platform
        </p>

        <h2 className="mb-4 text-4xl font-bold tracking-tight">
          Welcome to Beaconix{userName ? `, ${userName}` : ""}
        </h2>

        <p className="mb-8 max-w-xl text-lg leading-8 text-slate-600 dark:text-slate-400">
          Manage your customers, jobs and business operations
          in one place. Grow your business with clarity.
        </p>

        {/* Real Dashboard Analytics — KPI Overview Bar */}
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {/* Card 1: Completion Rate */}
          <div className="saas-card rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#303036] dark:bg-[#18181b]">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Completion Rate
              </p>
              <span className="text-base" aria-hidden="true">🎯</span>
            </div>
            {isLoadingAnalytics ? (
              <div className="mt-3 animate-pulse space-y-2">
                <div className="h-7 w-16 rounded bg-slate-200 dark:bg-[#27272a]"></div>
                <div className="h-2 w-full rounded bg-slate-200 dark:bg-[#27272a]"></div>
              </div>
            ) : (
              <>
                <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {analytics.completionRate}%
                </p>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all duration-500 dark:bg-blue-500"
                    style={{ width: `${analytics.completionRate}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {analytics.completedJobs} of {analytics.totalJobs} jobs completed
                </p>
              </>
            )}
          </div>

          {/* Card 2: Overdue Jobs */}
          <div
            className={`saas-card rounded-xl border p-5 shadow-sm ${
              !isLoadingAnalytics && analytics.overdueJobs.length > 0
                ? "border-red-300 bg-red-50/50 dark:border-red-900/60 dark:bg-red-950/20"
                : "border-slate-200 bg-white dark:border-[#303036] dark:bg-[#18181b]"
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Overdue Jobs
              </p>
              <span className="text-base" aria-hidden="true">⚠️</span>
            </div>
            {isLoadingAnalytics ? (
              <div className="mt-3 animate-pulse space-y-2">
                <div className="h-7 w-12 rounded bg-slate-200 dark:bg-[#27272a]"></div>
                <div className="h-4 w-28 rounded bg-slate-200 dark:bg-[#27272a]"></div>
              </div>
            ) : (
              <>
                <p
                  className={`mt-2 text-3xl font-bold tracking-tight ${
                    analytics.overdueJobs.length > 0
                      ? "text-red-600 dark:text-red-400"
                      : "text-slate-900 dark:text-white"
                  }`}
                >
                  {analytics.overdueJobs.length}
                </p>
                <p
                  className={`mt-3 text-xs ${
                    analytics.overdueJobs.length > 0
                      ? "font-medium text-red-600 dark:text-red-300"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {analytics.overdueJobs.length > 0
                    ? "Requires urgent attention"
                    : "All jobs on schedule"}
                </p>
              </>
            )}
          </div>

          {/* Card 3: Upcoming Jobs (Next 7 Days) */}
          <div className="saas-card rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#303036] dark:bg-[#18181b]">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Due Next 7 Days
              </p>
              <span className="text-base" aria-hidden="true">📅</span>
            </div>
            {isLoadingAnalytics ? (
              <div className="mt-3 animate-pulse space-y-2">
                <div className="h-7 w-12 rounded bg-slate-200 dark:bg-[#27272a]"></div>
                <div className="h-4 w-28 rounded bg-slate-200 dark:bg-[#27272a]"></div>
              </div>
            ) : (
              <>
                <p className="mt-2 text-3xl font-bold tracking-tight text-blue-600 dark:text-blue-400">
                  {analytics.upcomingJobs.length}
                </p>
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  Scheduled through {analytics.maxUpcomingStr}
                </p>
              </>
            )}
          </div>

          {/* Card 4: Customers Overview */}
          <div className="saas-card rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-[#303036] dark:bg-[#18181b]">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active Customers
              </p>
              <span className="text-base" aria-hidden="true">👥</span>
            </div>
            {isLoadingAnalytics ? (
              <div className="mt-3 animate-pulse space-y-2">
                <div className="h-7 w-12 rounded bg-slate-200 dark:bg-[#27272a]"></div>
                <div className="h-4 w-28 rounded bg-slate-200 dark:bg-[#27272a]"></div>
              </div>
            ) : (
              <>
                <p className="mt-2 text-3xl font-bold tracking-tight text-green-600 dark:text-green-400">
                  {analytics.activeCustomers}
                </p>
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  {analytics.totalCustomers} total ({analytics.inactiveCustomers} inactive)
                </p>
              </>
            )}
          </div>
        </div>

        {/* Main Dashboard 3-Column Grid */}
        <div className="grid items-start gap-6 sm:grid-cols-2 lg:grid-cols-3">

          {/* Customers Card */}
          <div className="saas-card rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#303036] dark:bg-[#18181b]">
            <h3 className="mb-4 text-lg font-semibold">
              {editingCustomerId !== null
                ? "Edit Customer"
                : "Add Customer"}
            </h3>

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
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white"
              />

              <input
                type="tel"
                placeholder="Phone number"
                value={customerPhone}
                disabled={isSavingCustomer}
                onChange={(event) =>
                  setCustomerPhone(event.target.value)
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={isSavingCustomer}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {isSavingCustomer
                    ? editingCustomerId !== null
                      ? "Updating..."
                      : "Adding..."
                    : editingCustomerId !== null
                    ? "Update Customer"
                    : "Add Customer"}
                </button>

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
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:hover:bg-[#3f3f46]"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            {/* Customer List */}
            <div className="mt-6 border-t border-slate-200 pt-4 dark:border-[#3f3f46]">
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
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#27272a] dark:text-slate-300 dark:hover:bg-[#3f3f46]"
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
                className="mb-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white"
              />

              {(searchQuery || customerStatusFilter !== "All") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setCustomerStatusFilter("All");
                    setCustomerPage(1);
                  }}
                  className="mb-3 text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
                >
                  Reset filters
                </button>
              )}

              {/* Loading, Error, Empty and Search Results */}
              {isLoadingCustomers ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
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
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No customers added yet.
                </p>
              ) : filteredCustomers.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No matching customers found.
                </p>
              ) : (
                <>
                  <div className="space-y-3">
                    {paginatedCustomers.map((customer) => {
                    const isDeletingThis = deletingCustomerId === customer.id;
                    const isUpdatingThis = updatingStatusId === customer.id;
                    const isBusy = isDeletingThis || isUpdatingThis || isSavingCustomer;

                    return (
                      <div
                        key={customer.id}
                        className="saas-card action-card rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#3f3f46] dark:bg-[#27272a]"
                      >
                        {/* Name and Status */}
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {customer.name}
                          </p>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              customer.status === "Active"
                                ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300"
                                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                            }`}
                          >
                            {customer.status}
                          </span>
                        </div>

                        {/* Phone */}
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">
                          {customer.phone}
                        </p>

                        {/* Action Buttons */}
                        <div className="card-actions mt-4 flex-wrap items-center">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setEditingCustomerId(customer.id);
                              setCustomerName(customer.name);
                              setCustomerPhone(customer.phone);
                              setCustomerActionError(null);
                            }}
                            className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-60 dark:bg-[#3f3f46] dark:text-white dark:hover:bg-[#52525b]"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusToggle(customer)}
                            className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-60 dark:bg-blue-950 dark:text-blue-300 dark:hover:bg-blue-900"
                          >
                            {isUpdatingThis ? "Updating..." : "Change Status"}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleCustomerDelete(customer)}
                            className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-60 dark:bg-red-950 dark:text-red-300 dark:hover:bg-red-900"
                          >
                            {isDeletingThis ? "Deleting..." : "Delete"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  </div>

                  {filteredCustomers.length > DASHBOARD_PAGE_SIZE && (
                    <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-600 dark:border-[#3f3f46] dark:text-slate-400">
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
                          className="rounded-md border border-slate-300 px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-[#52525b] dark:hover:bg-[#27272a]"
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
                          className="rounded-md border border-slate-300 px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-[#52525b] dark:hover:bg-[#27272a]"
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

          {/* Jobs Card */}
          <div
            id="job-form-card"
            className="saas-card rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#303036] dark:bg-[#18181b]"
          >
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
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Job Title *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Electrical Inspection"
                  value={jobTitle}
                  disabled={isSavingJob}
                  onChange={(event) => setJobTitle(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="job-customer"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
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
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Due Date *
                </label>
                <input
                  type="date"
                  value={jobDueDate}
                  disabled={isSavingJob}
                  onChange={(event) => setJobDueDate(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:[color-scheme:dark]"
                />
              </div>

              {/* Scheduling Fields (Phase 6) */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-[#3f3f46] dark:bg-[#202024]">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    📅 Schedule Job (Optional)
                  </span>
                  {jobScheduledDate && (
                    <button
                      type="button"
                      onClick={() => {
                        setJobScheduledDate("");
                        setJobStartTime("");
                        setJobEndTime("");
                      }}
                      className="text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      Clear Schedule
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Scheduled Date
                    </label>
                    <input
                      type="date"
                      value={jobScheduledDate}
                      disabled={isSavingJob}
                      onChange={(event) => setJobScheduledDate(event.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:[color-scheme:dark]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Start Time
                      </label>
                      <input
                        type="time"
                        value={jobStartTime}
                        disabled={isSavingJob}
                        onChange={(event) => setJobStartTime(event.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:[color-scheme:dark]"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                        End Time
                      </label>
                      <input
                        type="time"
                        value={jobEndTime}
                        disabled={isSavingJob}
                        onChange={(event) => setJobEndTime(event.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:[color-scheme:dark]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-700 outline-none focus:border-blue-500 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white"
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
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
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
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:hover:bg-[#3f3f46]"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="mt-6 border-t border-slate-200 pt-4 dark:border-[#3f3f46]">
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
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#27272a] dark:text-slate-300 dark:hover:bg-[#3f3f46]"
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
                className="mb-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white"
              />

              {(jobSearchQuery || jobStatusFilter !== "All") && (
                <button
                  type="button"
                  onClick={() => {
                    setJobSearchQuery("");
                    setJobStatusFilter("All");
                    setJobPage(1);
                  }}
                  className="mb-3 text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
                >
                  Reset job filters
                </button>
              )}

              {isLoadingJobs ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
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
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No jobs added yet.
                </p>
              ) : filteredJobs.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No matching jobs found.
                </p>
              ) : (
                <>
                  <div className="space-y-3">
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
                      <div
                        key={job.id}
                        className={`saas-card action-card rounded-xl border p-4 shadow-sm ${
                          isOverdue
                            ? "border-red-300 bg-white dark:border-red-900/60 dark:bg-[#27272a]"
                            : "border-slate-200 bg-white dark:border-[#3f3f46] dark:bg-[#27272a]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <h5 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                              {job.title}
                            </h5>
                            {isOverdue && (
                              <span className="mt-1 inline-flex items-center gap-1 rounded bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700 dark:bg-red-950 dark:text-red-300">
                                <span>⚠️</span>
                                <span>Overdue</span>
                              </span>
                            )}
                          </div>

                          <span
                            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                              job.status === "Pending"
                                ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
                                : job.status === "In Progress"
                                ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                                : "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300"
                            }`}
                          >
                            {job.status}
                          </span>
                        </div>

                        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                          Customer: {customerName}
                        </p>

                        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                          <span>Due: {job.dueDate}</span>
                          {isUpcoming && (
                            <span className="rounded bg-blue-100 px-1.5 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                              {job.dueDate === analytics.todayStr
                                ? "Due Today"
                                : "Due Soon"}
                            </span>
                          )}
                        </p>

                        {/* Scheduled info badge if set */}
                        {job.scheduledDate && (
                          <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                            <span>📅 Scheduled:</span>
                            <span>{job.scheduledDate}</span>
                            {job.startTime && (
                              <span>
                                @ {formatTimeDisplay(job.startTime)}
                                {job.endTime ? ` - ${formatTimeDisplay(job.endTime)}` : ""}
                              </span>
                            )}
                          </p>
                        )}

                        <div className="card-actions mt-4 flex-wrap items-center">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSelectJobForEdit(job)}
                            className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-60 dark:bg-[#3f3f46] dark:text-white dark:hover:bg-[#52525b]"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleJobDelete(job)}
                            className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-60 dark:bg-red-950 dark:text-red-300 dark:hover:bg-red-900"
                          >
                            {isDeletingThis ? "Deleting..." : "Delete"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  </div>

                  {filteredJobs.length > DASHBOARD_PAGE_SIZE && (
                    <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-600 dark:border-[#3f3f46] dark:text-slate-400">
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
                          className="rounded-md border border-slate-300 px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-[#52525b] dark:hover:bg-[#27272a]"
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
                          className="rounded-md border border-slate-300 px-2.5 py-1 font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-[#52525b] dark:hover:bg-[#27272a]"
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

          {/* Business Insights & Analytics Card */}
          <div className="saas-card rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#303036] dark:bg-[#18181b]">
            <h3 className="mb-4 text-lg font-semibold">
              Business Insights
            </h3>

            {isLoadingAnalytics ? (
              <div className="space-y-4">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Calculating analytics...
                </p>
                <div className="animate-pulse space-y-3">
                  <div className="h-4 w-28 rounded bg-slate-200 dark:bg-[#27272a]" />
                  <div className="h-6 w-16 rounded bg-slate-200 dark:bg-[#27272a]" />
                  <div className="h-2 w-full rounded bg-slate-200 dark:bg-[#27272a]" />
                  <div className="h-4 w-32 rounded bg-slate-200 dark:bg-[#27272a]" />
                  <div className="h-16 w-full rounded bg-slate-200 dark:bg-[#27272a]" />
                </div>
              </div>
            ) : customerFetchError || jobFetchError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
                <p className="font-semibold">Unable to calculate full analytics</p>
                <p className="mt-1 text-xs">{customerFetchError || jobFetchError}</p>
                <button
                  type="button"
                  onClick={() => {
                    if (customerFetchError) fetchCustomers();
                    if (jobFetchError) fetchJobs();
                  }}
                  className="mt-2 font-medium underline hover:no-underline"
                >
                  Retry Loading
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {/* 1. Job Completion Progress Indicator */}
                <div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Overall Completion
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {analytics.completionRate}%
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-500 dark:bg-blue-500"
                      style={{ width: `${analytics.completionRate}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {analytics.completedJobs} of {analytics.totalJobs} jobs completed
                  </p>
                </div>

                {/* 2. Overdue Jobs (Prominently Highlighted) */}
                {analytics.overdueJobs.length > 0 ? (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-900/60 dark:bg-red-950/30">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span aria-hidden="true">⚠️</span>
                        <h4 className="text-sm font-semibold text-red-800 dark:text-red-200">
                          Overdue Jobs ({analytics.overdueJobs.length})
                        </h4>
                      </div>
                      <span className="rounded-full bg-red-200 px-2 py-0.5 text-xs font-bold text-red-800 dark:bg-red-900 dark:text-red-200">
                        Urgent
                      </span>
                    </div>

                    <ul className="mt-3 space-y-2">
                      {analytics.overdueJobs.slice(0, 3).map((job) => {
                        const custName =
                          job.customer?.name ??
                          customers.find((c) => c.id === job.customerId)?.name ??
                          "Unknown customer";
                        return (
                          <li
                            key={job.id}
                            className="flex items-start justify-between text-xs text-red-900 dark:text-red-200"
                          >
                            <div className="min-w-0 pr-2">
                              <p className="truncate font-semibold">{job.title}</p>
                              <p className="text-red-700 dark:text-red-300">{custName}</p>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-red-700 dark:text-red-300">
                              Due {job.dueDate}
                            </span>
                          </li>
                        );
                      })}
                    </ul>

                    {analytics.overdueJobs.length > 3 && (
                      <p className="mt-2 text-xs font-medium text-red-700 dark:text-red-300">
                        +{analytics.overdueJobs.length - 3} more overdue
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-xs font-medium text-green-800 dark:border-green-900/60 dark:bg-green-950/30 dark:text-green-300">
                    <span aria-hidden="true">✅</span>
                    <span>No overdue jobs. All jobs are on schedule!</span>
                  </div>
                )}

                {/* 3. Upcoming Jobs (Next 7 Calendar Days) */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-[#303036] dark:bg-[#111113]">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span aria-hidden="true">📅</span>
                      <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                        Due Next 7 Days ({analytics.upcomingJobs.length})
                      </h4>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Through {analytics.maxUpcomingStr}
                    </span>
                  </div>

                  {analytics.upcomingJobs.length > 0 ? (
                    <ul className="mt-3 space-y-2">
                      {analytics.upcomingJobs.slice(0, 3).map((job) => {
                        const custName =
                          job.customer?.name ??
                          customers.find((c) => c.id === job.customerId)?.name ??
                          "Unknown customer";
                        const isToday = job.dueDate === analytics.todayStr;
                        return (
                          <li
                            key={job.id}
                            className="flex items-start justify-between text-xs text-slate-700 dark:text-slate-300"
                          >
                            <div className="min-w-0 pr-2">
                              <p className="truncate font-semibold text-slate-900 dark:text-white">
                                {job.title}
                              </p>
                              <p className="text-slate-500 dark:text-slate-400">{custName}</p>
                            </div>
                            <span
                              className={`shrink-0 font-mono text-[11px] font-semibold ${
                                isToday
                                  ? "text-blue-600 dark:text-blue-400 font-bold"
                                  : "text-slate-600 dark:text-slate-400"
                              }`}
                            >
                              {isToday ? "Today" : job.dueDate}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      No jobs scheduled in the next 7 days.
                    </p>
                  )}

                  {analytics.upcomingJobs.length > 3 && (
                    <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                      +{analytics.upcomingJobs.length - 3} more upcoming
                    </p>
                  )}
                </div>

                {/* 4. Job Pipeline Breakdown */}
                <div>
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-[#303036]">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Job Pipeline
                    </h4>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {analytics.totalJobs} Total
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-red-50 p-2.5 dark:bg-red-950/30">
                      <p className="text-xs font-medium text-red-700 dark:text-red-300">Pending</p>
                      <p className="text-lg font-bold text-red-600 dark:text-red-400">
                        {analytics.pendingJobs}
                      </p>
                    </div>
                    <div className="rounded-lg bg-blue-50 p-2.5 dark:bg-blue-950/30">
                      <p className="text-xs font-medium text-blue-700 dark:text-blue-300">In Progress</p>
                      <p className="text-lg font-bold text-blue-600 dark:text-blue-400">
                        {analytics.inProgressJobs}
                      </p>
                    </div>
                    <div className="rounded-lg bg-green-50 p-2.5 dark:bg-green-950/30">
                      <p className="text-xs font-medium text-green-700 dark:text-green-300">Completed</p>
                      <p className="text-lg font-bold text-green-600 dark:text-green-400">
                        {analytics.completedJobs}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 5. Customer Base Breakdown */}
                <div>
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-[#303036]">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Customer Base
                    </h4>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {analytics.totalCustomers} Total
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-lg bg-green-50 p-2.5 dark:bg-green-950/30">
                      <p className="text-xs font-medium text-green-700 dark:text-green-300">Active</p>
                      <p className="text-lg font-bold text-green-600 dark:text-green-400">
                        {analytics.activeCustomers}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-100 p-2.5 dark:bg-[#27272a]">
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Inactive</p>
                      <p className="text-lg font-bold text-slate-700 dark:text-slate-200">
                        {analytics.inactiveCustomers}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Phase 6: Job Scheduling & Interactive Calendar Section */}
        <section className="mt-12">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Job Calendar & Daily Agenda
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Interactive schedule for assigned and upcoming jobs. Click any day to view or schedule tasks.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTodayClick}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:hover:bg-[#3f3f46]"
              >
                Today
              </button>
              <div className="flex items-center rounded-lg border border-slate-300 bg-white dark:border-[#52525b] dark:bg-[#27272a]">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Previous month"
                  className="px-3 py-1.5 text-sm font-bold text-slate-700 hover:bg-slate-100 dark:text-white dark:hover:bg-[#3f3f46]"
                >
                  ‹
                </button>
                <span className="min-w-[130px] px-2 text-center text-sm font-semibold text-slate-800 dark:text-white">
                  {MONTH_NAMES[calendarMonth]} {calendarYear}
                </span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Next month"
                  className="px-3 py-1.5 text-sm font-bold text-slate-700 hover:bg-slate-100 dark:text-white dark:hover:bg-[#3f3f46]"
                >
                  ›
                </button>
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Interactive Month Calendar (7 cols on lg, 8 on xl) */}
            <div className="saas-card rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#303036] dark:bg-[#18181b] lg:col-span-7 xl:col-span-8">
              {/* Weekday column headers */}
              <div className="mb-2 grid grid-cols-7 gap-1 text-center text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {WEEKDAYS.map((day) => (
                  <div key={day} className="py-1">
                    {day}
                  </div>
                ))}
              </div>

              {/* Month day cells grid */}
              <div className="grid grid-cols-7 gap-1">
                {calendarGrid.map((cell) => {
                  const cellJobs = jobsByDate[cell.dateStr] || [];
                  const isToday = cell.dateStr === analytics.todayStr;
                  const isSelected = cell.dateStr === selectedCalendarDate;

                  return (
                    <div
                      key={cell.dateStr}
                      role="button"
                      tabIndex={0}
                      aria-label={`${formatDisplayDate(cell.dateStr)}, ${cellJobs.length} scheduled ${cellJobs.length === 1 ? "job" : "jobs"}`}
                      onClick={() => {
                        setSelectedCalendarDate(cell.dateStr);
                        // If cell is outside current month, auto-sync viewing month
                        const [y, m] = cell.dateStr.split("-").map(Number);
                        if (y !== calendarYear || m - 1 !== calendarMonth) {
                          setCalendarYear(y);
                          setCalendarMonth(m - 1);
                        }
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedCalendarDate(cell.dateStr);
                          const [y, m] = cell.dateStr.split("-").map(Number);
                          if (y !== calendarYear || m - 1 !== calendarMonth) {
                            setCalendarYear(y);
                            setCalendarMonth(m - 1);
                          }
                        }
                      }}
                      className={`group relative flex min-h-[90px] flex-col rounded-lg border p-1.5 transition-all cursor-pointer ${
                        isSelected
                          ? "border-blue-500 ring-2 ring-blue-500/30 bg-blue-50/20 dark:bg-blue-950/20"
                          : cell.isCurrentMonth
                          ? "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 dark:border-[#2f2f35] dark:bg-[#18181b] dark:hover:bg-[#202024]"
                          : "border-slate-100 bg-slate-50/50 text-slate-400 dark:border-[#222226] dark:bg-[#121214] dark:text-slate-600"
                      }`}
                    >
                      {/* Day number & indicators */}
                      <div className="flex items-center justify-between">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                            isToday
                              ? "bg-blue-600 text-white font-bold"
                              : isSelected
                              ? "font-bold text-blue-600 dark:text-blue-400"
                              : cell.isCurrentMonth
                              ? "text-slate-700 dark:text-slate-200"
                              : "text-slate-400 dark:text-slate-600"
                          }`}
                        >
                          {cell.dayNum}
                        </span>

                        {cellJobs.length > 0 && (
                          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            {cellJobs.length} {cellJobs.length === 1 ? "job" : "jobs"}
                          </span>
                        )}
                      </div>

                      {/* Job pills scheduled for this day */}
                      <div className="mt-1 flex-1 space-y-1 overflow-hidden">
                        {cellJobs.slice(0, 2).map((job) => (
                          <button
                            key={job.id}
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleSelectJobForEdit(job);
                            }}
                            className={`w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium transition-opacity hover:opacity-80 ${
                              job.status === "Pending"
                                ? "bg-red-100 text-red-800 dark:bg-red-950/90 dark:text-red-300"
                                : job.status === "In Progress"
                                ? "bg-blue-100 text-blue-800 dark:bg-blue-950/90 dark:text-blue-300"
                                : "bg-green-100 text-green-800 dark:bg-green-950/90 dark:text-green-300"
                            }`}
                            title={`${job.title} (${job.status})${job.startTime ? ` @ ${formatTimeDisplay(job.startTime)}` : ""}`}
                          >
                            {job.startTime ? `${job.startTime.slice(0, 5)} ` : ""}
                            {job.title}
                          </button>
                        ))}

                        {cellJobs.length > 2 && (
                          <p className="px-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            +{cellJobs.length - 2} more
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Calendar footer legend */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-[#2f2f35] dark:text-slate-400">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-red-500" /> Pending
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-blue-500" /> In Progress
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-green-500" /> Completed
                  </span>
                </div>
                <span>Click any day to view its agenda</span>
              </div>
            </div>

            {/* Daily Agenda Side Panel (5 cols on lg, 4 on xl) */}
            <div className="saas-card flex flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#303036] dark:bg-[#18181b] lg:col-span-5 xl:col-span-4">
              <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-[#303036]">
                <div>
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    Daily Agenda
                  </h4>
                  <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                    {formatDisplayDate(selectedCalendarDate)}
                    {selectedCalendarDate === analytics.todayStr && " (Today)"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleScheduleForDate(selectedCalendarDate)}
                  className="rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  + Add for Date
                </button>
              </div>

              {/* Agenda items list */}
              <div className="flex-1 space-y-3 overflow-y-auto">
                {isLoadingJobs ? (
                  <div className="space-y-3 py-4">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Loading schedule...
                    </p>
                    <div className="animate-pulse space-y-2.5">
                      <div className="h-20 w-full rounded-lg bg-slate-200 dark:bg-[#27272a]" />
                      <div className="h-20 w-full rounded-lg bg-slate-200 dark:bg-[#27272a]" />
                    </div>
                  </div>
                ) : jobFetchError ? (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
                    <p>{jobFetchError}</p>
                    <button
                      type="button"
                      onClick={fetchJobs}
                      className="mt-2 font-medium underline hover:no-underline"
                    >
                      Retry
                    </button>
                  </div>
                ) : selectedDateJobs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center">
                    <span className="text-3xl" aria-hidden="true">📅</span>
                    <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                      No jobs scheduled
                    </p>
                    <p className="mt-1 max-w-[200px] text-xs text-slate-500 dark:text-slate-400">
                      There are no jobs scheduled for this date.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleScheduleForDate(selectedCalendarDate)}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-blue-600 bg-white px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50 dark:bg-[#27272a] dark:text-blue-400 dark:hover:bg-[#323236]"
                    >
                      <span>➕ Schedule a Job</span>
                    </button>
                  </div>
                ) : (
                  selectedDateJobs.map((job) => {
                    const custName =
                      job.customer?.name ??
                      customers.find((c) => c.id === job.customerId)?.name ??
                      "Unknown customer";

                    return (
                      <div
                        key={job.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 transition-colors hover:border-slate-300 dark:border-[#303036] dark:bg-[#202024] dark:hover:border-[#3f3f46]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h5 className="font-semibold text-slate-900 dark:text-white">
                            {job.title}
                          </h5>

                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              job.status === "Pending"
                                ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
                                : job.status === "In Progress"
                                ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                                : "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300"
                            }`}
                          >
                            {job.status}
                          </span>
                        </div>

                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          Customer: <span className="font-medium">{custName}</span>
                        </p>

                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          {job.startTime ? (
                            <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                              🕒 {formatTimeDisplay(job.startTime)}
                              {job.endTime ? ` – ${formatTimeDisplay(job.endTime)}` : ""}
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">
                              🕒 No specific time set
                            </span>
                          )}

                          <span>Due: {job.dueDate}</span>
                        </div>

                        <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-200/60 pt-2 dark:border-[#303036]/60">
                          <button
                            type="button"
                            onClick={() => handleSelectJobForEdit(job)}
                            className="rounded bg-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-300 dark:bg-[#303036] dark:text-slate-200 dark:hover:bg-[#3f3f46]"
                          >
                            Edit Job
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
