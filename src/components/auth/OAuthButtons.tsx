"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

type OAuthProvider = "google" | "github";

type OAuthButtonsProps = {
  mode: "login" | "signup";
  disabled?: boolean;
  onError: (message: string) => void;
};

const GoogleIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden className={className}>
    <path
      fill="currentColor"
      d="M21.35 11.1H12v2.98h5.35c-.23 1.5-1.74 4.4-5.35 4.4-3.22 0-5.85-2.67-5.85-5.98s2.63-5.98 5.85-5.98c1.83 0 3.06.78 3.76 1.45l2.56-2.48C16.68 3.96 14.55 3 12 3 7.03 3 3 7.03 3 12s4.03 9 9 9c5.19 0 8.64-3.65 8.64-8.79 0-.59-.06-1.04-.29-1.11Z"
    />
  </svg>
);

const GithubIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden className={className}>
    <path
      fill="currentColor"
      d="M12 2C6.48 2 2 6.58 2 12.22c0 4.5 2.87 8.32 6.84 9.67.5.1.68-.22.68-.49 0-.24-.01-.87-.01-1.7-2.78.61-3.37-1.36-3.37-1.36-.45-1.18-1.11-1.49-1.11-1.49-.91-.63.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.9 1.56 2.35 1.11 2.92.85.09-.66.35-1.11.63-1.37-2.22-.26-4.55-1.13-4.55-5.04 0-1.11.39-2.02 1.03-2.74-.1-.26-.45-1.3.1-2.7 0 0 .84-.27 2.75 1.04A9.4 9.4 0 0 1 12 7.04c.85 0 1.7.12 2.5.34 1.9-1.31 2.74-1.04 2.74-1.04.55 1.4.2 2.44.1 2.7.64.72 1.03 1.63 1.03 2.74 0 3.92-2.34 4.78-4.57 5.03.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.6.69.49A10.04 10.04 0 0 0 22 12.22C22 6.58 17.52 2 12 2Z"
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
      onError("Unexpected error starting social authentication. Please try again.");
      setActiveProvider(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          size="default"
          disabled={disabled || activeProvider !== null}
          onClick={() => handleOAuth("google")}
          className="w-full gap-2 border-input bg-background text-foreground hover:bg-accent"
        >
          {activeProvider === "google" ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <GoogleIcon className="size-4" />
          )}
          <span>{activeProvider === "google" ? "Redirecting..." : `${verb} with Google`}</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="default"
          disabled={disabled || activeProvider !== null}
          onClick={() => handleOAuth("github")}
          className="w-full gap-2 border-input bg-background text-foreground hover:bg-accent"
        >
          {activeProvider === "github" ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <GithubIcon className="size-4" />
          )}
          <span>{activeProvider === "github" ? "Redirecting..." : `${verb} with GitHub`}</span>
        </Button>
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
