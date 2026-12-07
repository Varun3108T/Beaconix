"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Login03 from "@/components/ui/login-03";
import { Button } from "@/components/ui/button";
import { InteractiveHoverButton } from "@/components/ui/interactive-hover-button";
import OAuthButtons from "@/components/auth/OAuthButtons";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [sendingMagicLink, setSendingMagicLink] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const supabase = createClient();

  const handleMagicLink = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage("Enter your email address above to receive a magic sign-in link.");
      return;
    }

    setSendingMagicLink(true);
    try {
      const emailRedirectTo = `${window.location.origin}/auth/callback`;
      const { error } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: { emailRedirectTo },
      });

      if (error) {
        setErrorMessage(error.message);
      } else {
        setSuccessMessage(`Magic link sent to ${trimmedEmail}.`);
      }
    } catch {
      setErrorMessage("Unable to send magic link right now. Please try again.");
    } finally {
      setSendingMagicLink(false);
    }
  };

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setErrorMessage("Please enter your email address.");
      return;
    }

    if (!password) {
      setErrorMessage("Please enter your password.");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error) {
        setErrorMessage(error.message);
        setLoading(false);
        return;
      }

      setSuccessMessage("Signed in. Opening workspace...");
      router.push("/");
      router.refresh();
    } catch {
      setErrorMessage(
        "An unexpected error occurred during sign in. Please try again."
      );
      setLoading(false);
    }
  };

  return (
    <Login03
      title="Sign in."
      subtitle="Welcome back to Beaconix. Enter your email and password to continue."
      footer={
        <p>
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            className="font-medium text-foreground underline underline-offset-4 hover:opacity-80"
          >
            Create an account
          </Link>
        </p>
      }
    >
      <div className="space-y-4">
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
            <span>{successMessage}</span>
          </div>
        )}

        <OAuthButtons
          mode="login"
          disabled={loading || sendingMagicLink}
          onError={(msg) => {
            setSuccessMessage(null);
            setErrorMessage(msg);
          }}
        />

        <form onSubmit={handleLogin} className="space-y-4" noValidate>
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
            <div className="relative mt-1.5">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                className="w-full rounded-md border border-input bg-background px-3.5 py-2.5 pr-10 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/60 focus:border-foreground focus:ring-2 focus:ring-ring/15 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden />
                ) : (
                  <Eye className="size-4" aria-hidden />
                )}
              </button>
            </div>
          </div>

          <InteractiveHoverButton
            type="submit"
            disabled={loading || sendingMagicLink}
            text={loading ? "Signing in..." : "Log In"}
            className="w-full py-2.5 text-sm"
          />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={loading || sendingMagicLink}
            onClick={handleMagicLink}
            className="w-full gap-2 text-xs text-muted-foreground hover:text-foreground"
          >
            {sendingMagicLink ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Mail className="size-3.5" aria-hidden />
            )}
            {sendingMagicLink ? "Sending magic link..." : "Email me a magic sign-in link"}
          </Button>
        </form>
      </div>
    </Login03>
  );
}
