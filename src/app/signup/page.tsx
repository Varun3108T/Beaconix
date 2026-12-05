"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getAuthCallbackErrorMessage } from "@/lib/auth/redirect";
import ThemeToggle from "@/components/ThemeToggle";

function CallbackErrorBanner({ suppressed }: { suppressed: boolean }) {
  const searchParams = useSearchParams();
  if (suppressed) return null;
  const callbackError = getAuthCallbackErrorMessage(searchParams.get("error"));
  if (!callbackError) return null;

  return (
    <div
      role="alert"
      className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
    >
      <p className="font-medium">{callbackError}</p>
    </div>
  );
}

export default function SignupPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isConfirmationRequired, setIsConfirmationRequired] = useState(false);

  const supabase = createClient();

  const handleSignup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsConfirmationRequired(false);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    // Client-side validations
    if (!trimmedName) {
      setErrorMessage("Please enter your full name.");
      return;
    }

    if (!trimmedEmail) {
      setErrorMessage("Please enter your email address.");
      return;
    }

    if (!password) {
      setErrorMessage("Please enter a password.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("Password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match. Please re-enter.");
      return;
    }

    setLoading(true);

    try {
      const emailRedirectTo = `${window.location.origin}/auth/callback`;

      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            full_name: trimmedName,
          },
          emailRedirectTo,
        },
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      // Check if email confirmation is required
      // Supabase returns a user but a null session when email confirmation is active
      if (data.user && !data.session) {
        setIsConfirmationRequired(true);
        setSuccessMessage(
          "Registration successful! Please check your email inbox to confirm your account before logging in."
        );
      } else {
        setSuccessMessage(
          "Account created successfully! You are now signed in."
        );
      }

      // Clear password fields on successful submission
      setPassword("");
      setConfirmPassword("");
    } catch {
      setErrorMessage(
        "An unexpected error occurred during registration. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mono-grid-bg min-h-screen bg-[#fafafa] text-black dark:bg-black dark:text-white">
      {/* Header */}
      <header className="border-b border-zinc-200 bg-white/85 px-6 py-4 backdrop-blur-md sm:px-8 dark:border-neutral-800 dark:bg-black/85">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-black dark:text-white"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-black text-xs font-bold tracking-tighter text-white dark:bg-white dark:text-black"
            >
              B
            </span>
            <span>Beaconix</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs font-medium tracking-wide text-zinc-500 sm:inline dark:text-zinc-400">
              Grow with clarity.
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-14 sm:px-6">
        <div className="saas-card rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-neutral-800 dark:bg-[#0d0d0d]">
          <div className="mb-7 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
              Get Started
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-black dark:text-white">
              Create your Beaconix account
            </h1>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              Manage customers, jobs, and billing in one monochrome workspace.
            </p>
          </div>

          <Suspense fallback={null}>
            <CallbackErrorBanner
              suppressed={Boolean(errorMessage || successMessage)}
            />
          </Suspense>

          {/* Error Banner */}
          {errorMessage && (
            <div
              role="alert"
              className="mb-6 rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-700 dark:text-red-400"
            >
              <p className="font-medium">{errorMessage}</p>
            </div>
          )}

          {/* Success Banner */}
          {successMessage && (
            <div
              role="status"
              className="mb-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-emerald-700 dark:text-emerald-400"
            >
              <p className="font-semibold">
                {isConfirmationRequired ? "Check your email" : "Success!"}
              </p>
              <p className="mt-1">{successMessage}</p>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSignup} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="fullName"
                className="block text-xs font-medium uppercase tracking-wider text-zinc-600 dark:text-zinc-400"
              >
                Full Name
              </label>
              <input
                id="fullName"
                name="fullName"
                type="text"
                required
                autoComplete="name"
                placeholder="Jane Doe"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={loading}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-black outline-none transition placeholder:text-zinc-400 focus:border-black focus:ring-2 focus:ring-black/10 disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-950 dark:text-white dark:placeholder:text-zinc-600 dark:focus:border-white dark:focus:ring-white/15"
              />
            </div>

            <div>
              <label
                htmlFor="email"
                className="block text-xs font-medium uppercase tracking-wider text-zinc-600 dark:text-zinc-400"
              >
                Email Address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-black outline-none transition placeholder:text-zinc-400 focus:border-black focus:ring-2 focus:ring-black/10 disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-950 dark:text-white dark:placeholder:text-zinc-600 dark:focus:border-white dark:focus:ring-white/15"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-medium uppercase tracking-wider text-zinc-600 dark:text-zinc-400"
              >
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="new-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-black outline-none transition placeholder:text-zinc-400 focus:border-black focus:ring-2 focus:ring-black/10 disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-950 dark:text-white dark:placeholder:text-zinc-600 dark:focus:border-white dark:focus:ring-white/15"
              />
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-xs font-medium uppercase tracking-wider text-zinc-600 dark:text-zinc-400"
              >
                Confirm Password
              </label>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                required
                autoComplete="new-password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={loading}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-black outline-none transition placeholder:text-zinc-400 focus:border-black focus:ring-2 focus:ring-black/10 disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-950 dark:text-white dark:placeholder:text-zinc-600 dark:focus:border-white dark:focus:ring-white/15"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full rounded-lg bg-black px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-black focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200 dark:focus:ring-white dark:focus:ring-offset-black"
            >
              {loading ? "Creating account..." : "Sign Up"}
            </button>
          </form>

          {/* Login Link */}
          <div className="mt-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-black underline underline-offset-4 hover:opacity-75 dark:text-white"
            >
              Log in
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
