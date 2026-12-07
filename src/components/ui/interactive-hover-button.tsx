"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

type InteractiveHoverBaseProps = {
  text?: string;
  children?: React.ReactNode;
  className?: string;
  showDot?: boolean;
};

export type InteractiveHoverButtonProps = InteractiveHoverBaseProps &
  React.ButtonHTMLAttributes<HTMLButtonElement>;

export type InteractiveHoverLinkProps = InteractiveHoverBaseProps & {
  href: string;
};

const BASE_CLASSES =
  "group relative inline-flex cursor-pointer items-center justify-center overflow-hidden rounded-full border border-border bg-background px-5 py-2.5 text-center text-sm font-medium text-foreground transition-colors duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50";

function InteractiveHoverInner({
  label,
  showDot = true,
}: {
  label: React.ReactNode;
  showDot?: boolean;
}) {
  return (
    <>
      <div className="relative z-10 flex items-center justify-center gap-2">
        {showDot && (
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full bg-primary transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform group-hover:scale-[110] motion-reduce:transition-none"
          />
        )}
        <span className="inline-block whitespace-nowrap transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-10 group-hover:opacity-0 motion-reduce:transition-none">
          {label}
        </span>
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 flex -translate-x-6 items-center justify-center gap-1.5 whitespace-nowrap text-primary-foreground opacity-0 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0 group-hover:opacity-100 motion-reduce:transition-none"
      >
        <span>{label}</span>
        <ArrowRight className="size-4 shrink-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5" />
      </div>
    </>
  );
}

const InteractiveHoverButton = React.forwardRef<
  HTMLButtonElement,
  InteractiveHoverButtonProps
>(({ text, children, className, showDot = true, type = "button", ...props }, ref) => {
  const label = children ?? text ?? "Button";
  return (
    <button
      ref={ref}
      type={type}
      className={cn(BASE_CLASSES, className)}
      {...props}
    >
      <InteractiveHoverInner label={label} showDot={showDot} />
    </button>
  );
});

InteractiveHoverButton.displayName = "InteractiveHoverButton";

function InteractiveHoverLink({
  href,
  text,
  children,
  className,
  showDot = true,
}: InteractiveHoverLinkProps) {
  const label = children ?? text ?? "Button";
  return (
    <Link href={href} className={cn(BASE_CLASSES, className)}>
      <InteractiveHoverInner label={label} showDot={showDot} />
    </Link>
  );
}

export { InteractiveHoverButton, InteractiveHoverLink };
