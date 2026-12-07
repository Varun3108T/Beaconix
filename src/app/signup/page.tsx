"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getAuthCallbackErrorMessage } from "@/lib/auth/redirect";
import Login03 from "@/components/ui/login-03";
import { InteractiveHoverButton } from "@/components/ui/interactive-hover-button";
import OAuthButtons from "@/components/auth/OAuthButtons";

function CallbackErrorBanner({ suppressed }: { suppressed: boolean }) {
  const searchParams = useSearchParams();
  if (suppressed) return null;
  const callbackError = getAuthCallbackErrorMessage(searchParams.get("error"));
  if (!callbackError) return null;

  return (
    <div
      role="alert"
      className="rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-700 dark:text-red-400"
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

      if (data.user && !data.session) {
        setIsConfirmationRequired(true);
        setSuccessMessage("Check your inbox to confirm your email.");
      } else {
        setSuccessMessage("Account created. Opening workspace...");
      }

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
    <Login03
      title={
        <>
          Join <span className="italic">Beaconix</span>.
        </>
      }
      subtitle="Create your private workspace for customers, jobs, and billing."
      quote={
        <>
          From first quote to paid receipt —{" "}
          <span className="italic text-foreground">zero clutter</span>,
          immutable snapshots, and complete clarity.
        </>
      }
      footer={
        <p>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-foreground underline underline-offset-4 hover:opacity-80"
          >
            Log in
          </Link>
        </p>
      }
    >
      <div className="space-y-4">
        <Suspense fallback={null}>
          <CallbackErrorBanner
            suppressed={Boolean(errorMessage || successMessage)}
          />
        </Suspense>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-700 dark:text-red-400"
          >
            <p className="font-medium">{errorMessage}</p>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-md border border-border bg-muted/60 px-3.5 py-2.5 text-xs font-medium text-foreground"
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-foreground"
            />
            <span>
              {isConfirmationRequired ? "Verification sent — " : ""}
              {successMessage}
            </span>
          </div>
        )}

        <OAuthButtons
          mode="signup"
          disabled={loading}
          onError={(msg) => {
            setSuccessMessage(null);
            setErrorMessage(msg);
          }}
        />

        <form onSubmit={handleSignup} className="space-y-3.5" noValidate>
          <div>
            <label
              htmlFor="fullName"
              className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
            >
              Full Name
            </label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              required
              autoComplete="name"
              placeholder="Your name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={loading}
              className="mt-1.5 w-full rounded-md border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/60 focus:border-foreground focus:ring-2 focus:ring-ring/15 disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="email"
              className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
            >
              Email Address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              className="mt-1.5 w-full rounded-md border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/60 focus:border-foreground focus:ring-2 focus:ring-ring/15 disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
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
              className="mt-1.5 w-full rounded-md border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/60 focus:border-foreground focus:ring-2 focus:ring-ring/15 disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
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
              className="mt-1.5 w-full rounded-md border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/60 focus:border-foreground focus:ring-2 focus:ring-ring/15 disabled:opacity-50"
            />
          </div>

          <InteractiveHoverButton
            type="submit"
            disabled={loading}
            text={loading ? "Creating account..." : "Sign Up"}
            className="w-full py-2.5 text-sm"
          />
        </form>
      </div>
    </Login03>
  );
}
