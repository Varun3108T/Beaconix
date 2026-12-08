"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type OAuthProvider = "google" | "github";

type OAuthButtonsProps = {
  mode: "login" | "signup";
  disabled?: boolean;
  onError: (message: string) => void;
};

const GoogleColorIcon = ({ className }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={className}
    fill="none"
  >
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-5.01 6.72-5.01Z"
    />
  </svg>
);

const GithubIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <path
      fill="currentColor"
      d="M12 1.27a11 11 0 0 0-3.48 21.46c.55.09.73-.24.73-.53v-1.85c-3.03.66-3.67-1.45-3.67-1.45-.5-1.26-1.21-1.6-1.21-1.6-.99-.68.07-.66.07-.66 1.09.08 1.67 1.12 1.67 1.12.97 1.66 2.54 1.18 3.16.9.1-.7.38-1.18.69-1.45-2.42-.27-4.96-1.21-4.96-5.4 0-1.19.42-2.17 1.12-2.93-.11-.28-.49-1.39.11-2.89 0 0 .92-.29 3 1.12a10.46 10.46 0 0 1 5.5 0c2.08-1.41 3-1.12 3-1.12.6 1.5.22 2.61.11 2.89.7.76 1.12 1.74 1.12 2.93 0 4.2-2.55 5.12-4.98 5.39.39.34.74 1.01.74 2.03v3.01c0 .29.19.63.74.53A11 11 0 0 0 12 1.27Z"
    />
  </svg>
);

export default function OAuthButtons({
  mode,
  disabled = false,
  onError,
}: OAuthButtonsProps) {
  const [activeProvider, setActiveProvider] = useState<OAuthProvider | null>(
    null
  );

  const verb = mode === "signup" ? "Sign up" : "Continue";

  const handleOAuth = async (provider: OAuthProvider) => {
    if (disabled || activeProvider) return;
    setActiveProvider(provider);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo },
      });

      if (error) {
        onError(
          error.message ||
            `Unable to ${verb.toLowerCase()} with ${
              provider === "google" ? "Google" : "GitHub"
            }.`
        );
        setActiveProvider(null);
      }
    } catch {
      onError(
        "Unexpected error starting social authentication. Please try again."
      );
      setActiveProvider(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          disabled={disabled || activeProvider !== null}
          onClick={() => handleOAuth("google")}
          className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-900 shadow-2xs transition-all duration-150 hover:border-zinc-300 hover:bg-zinc-50 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white dark:hover:border-neutral-700 dark:hover:bg-neutral-800"
        >
          {activeProvider === "google" ? (
            <Loader2
              className="size-[18px] shrink-0 animate-spin text-muted-foreground"
              aria-hidden="true"
            />
          ) : (
            <GoogleColorIcon className="size-[18px] shrink-0" />
          )}
          <span className="whitespace-nowrap">
            {activeProvider === "google"
              ? "Redirecting..."
              : `${verb} with Google`}
          </span>
        </button>

        <button
          type="button"
          disabled={disabled || activeProvider !== null}
          onClick={() => handleOAuth("github")}
          className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-900 shadow-2xs transition-all duration-150 hover:border-zinc-300 hover:bg-zinc-50 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white dark:hover:border-neutral-700 dark:hover:bg-neutral-800"
        >
          {activeProvider === "github" ? (
            <Loader2
              className="size-[18px] shrink-0 animate-spin text-muted-foreground"
              aria-hidden="true"
            />
          ) : (
            <GithubIcon className="size-[18px] shrink-0 text-[#181717] dark:text-white" />
          )}
          <span className="whitespace-nowrap">
            {activeProvider === "github"
              ? "Redirecting..."
              : `${verb} with GitHub`}
          </span>
        </button>
      </div>

      <div className="relative flex items-center py-1">
        <div className="flex-1 border-t border-border" />
        <span className="px-3 text-[11px] uppercase tracking-widest text-muted-foreground">
          or with email
        </span>
        <div className="flex-1 border-t border-border" />
      </div>
    </div>
  );
}
