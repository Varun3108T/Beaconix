// Login 3 adapted from Hirael <https://hirael.com/blocks/auth/login-03>
// MIT · Mohammad Shehadeh · https://github.com/MohammadShehadeh/hirael

"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import ThemeToggle from "@/components/ThemeToggle";
import BeaconixLogo from "@/components/BeaconixLogo";
import AsciiForest from "@/components/ui/ascii-forest";

const ENTER =
  "transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

const BeaconixMark = ({ className }: { className?: string }) => {
  return <BeaconixLogo className={className} />;
};

const jitter = (i: number) => {
  const value = Math.sin(i + 1) * 10_000;
  return value - Math.floor(value);
};

const FloatingPaths = ({ position }: { position: number }) => {
  const reduceMotion = useReducedMotion();
  const paths = React.useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        id: i,
        d: `M-${380 - i * 5 * position} -${189 + i * 6}C-${
          380 - i * 5 * position
        } -${189 + i * 6} -${312 - i * 5 * position} ${216 - i * 6} ${
          152 - i * 5 * position
        } ${343 - i * 6}C${616 - i * 5 * position} ${470 - i * 6} ${
          684 - i * 5 * position
        } ${875 - i * 6} ${684 - i * 5 * position} ${875 - i * 6}`,
        width: 0.5 + i * 0.03,
      })),
    [position]
  );

  return (
    <div className="pointer-events-none absolute inset-0">
      <svg
        className="h-full w-full text-white"
        fill="none"
        viewBox="0 0 696 316"
      >
        {paths.map((path) => (
          <motion.path
            key={path.id}
            d={path.d}
            initial={{ pathLength: 0.3 }}
            animate={
              reduceMotion
                ? undefined
                : { pathLength: 1, pathOffset: [0, 1, 0] }
            }
            stroke="currentColor"
            className="opacity-35"
            strokeOpacity={0.08 + path.id * 0.025}
            strokeWidth={path.width}
            transition={{
              duration: 20 + jitter(path.id) * 10,
              repeat: Number.POSITIVE_INFINITY,
              ease: "linear",
            }}
          />
        ))}
      </svg>
    </div>
  );
};

export type Login03Props = {
  title?: React.ReactNode;
  subtitle?: string;
  quote?: React.ReactNode;
  quoteAuthor?: string;
  quoteOrg?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
};

const Login03 = ({
  title = "Sign in to Beaconix.",
  subtitle = "Welcome back. Enter your credentials to open your workspace.",
  quote = (
    <>
      Every customer, job, quote, and invoice in one{" "}
      <span className="italic text-foreground">calm monochrome workspace</span>.
      Grow your business with clarity.
    </>
  ),
  quoteAuthor = "Operations",
  quoteOrg = "Beaconix",
  children,
  footer,
}: Login03Props) => {
  return (
    <section
      data-slot="login"
      className="relative min-h-svh overflow-hidden bg-background text-foreground lg:grid lg:grid-cols-2"
    >
      {/* Left Animated Editorial Panel — exact Forest ASCII backdrop (fixed, no theme change) */}
      <aside
        data-slot="login-aside"
        className="dark relative hidden h-full flex-col overflow-hidden border-e border-border bg-[#050608] p-10 text-white lg:flex"
      >
        <div className="absolute inset-0">
          <AsciiForest />
        </div>

        <div className="absolute inset-0">
          <FloatingPaths position={1} />
          <FloatingPaths position={-1} />
        </div>

        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, rgba(0,0,0,0.42) 0%, transparent 22%, transparent 56%, rgba(0,0,0,0.78) 100%)",
          }}
        />

        <Link
          href="/"
          className={cn(ENTER, "relative z-10 inline-flex items-center gap-2.5")}
        >
          <BeaconixMark />
          <span className="font-brand text-lg font-bold tracking-[-0.03em]">
            Beaconix
          </span>
        </Link>

        <figure
          className={cn(ENTER, "relative z-10 mt-auto flex flex-col gap-3")}
        >
          <blockquote className="font-serif text-2xl leading-[1.28] tracking-tight text-muted-foreground md:text-3xl">
            {quote}
          </blockquote>
          <figcaption className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground">
            <span>{quoteAuthor}</span>
            <span aria-hidden className="text-border">
              |
            </span>
            <span>{quoteOrg}</span>
          </figcaption>
        </figure>
      </aside>

      {/* Right Auth Panel */}
      <div
        data-slot="login-main"
        className="relative flex min-h-svh flex-col justify-center px-6 py-20 sm:px-8 lg:min-h-0"
      >
        {/* Subtle monochrome radial sheen */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-0 opacity-60"
        >
          <div
            className="absolute end-0 top-0 h-320 w-140 -translate-y-88 rounded-full"
            style={{
              background:
                "radial-gradient(68.54% 68.72% at 55.02% 31.46%, color-mix(in oklch, var(--foreground) 6%, transparent) 0, color-mix(in oklch, var(--foreground) 2%, transparent) 50%, color-mix(in oklch, var(--foreground) 1%, transparent) 80%)",
            }}
          />
          <div
            className="absolute end-0 top-0 h-320 w-60 translate-x-[5%] -translate-y-1/2 rounded-full"
            style={{
              background:
                "radial-gradient(50% 50% at 50% 50%, color-mix(in oklch, var(--foreground) 4%, transparent) 0, color-mix(in oklch, var(--foreground) 1%, transparent) 80%, transparent 100%)",
            }}
          />
        </div>

        {/* Top Bar: Home Back Link + Theme Toggle */}
        <Button
          asChild
          variant="ghost"
          size="sm"
          className={cn(ENTER, "absolute start-5 top-6 z-10 gap-1.5")}
        >
          <Link href="/">
            <ChevronLeft className="size-4 rtl:rotate-180" />
            Home
          </Link>
        </Button>

        <div className="absolute end-5 top-6 z-10">
          <ThemeToggle />
        </div>

        <div
          data-slot="login-panel"
          className="relative z-10 mx-auto w-full space-y-6 sm:max-w-sm"
        >
          <Link
            href="/"
            className={cn(ENTER, "inline-flex items-center gap-2.5 lg:hidden")}
          >
            <BeaconixMark />
            <span className="text-base font-semibold tracking-[-0.025em]">
              Beaconix
            </span>
          </Link>

          <div data-slot="login-header" className="flex flex-col gap-2">
            <h1
              className={cn(
                ENTER,
                "font-serif text-4xl font-medium tracking-tight sm:text-[2.6rem] sm:leading-[1.1]"
              )}
            >
              {title}
            </h1>
            <p className={cn(ENTER, "text-sm text-muted-foreground")}>
              {subtitle}
            </p>
          </div>

          {children}

          {footer && (
            <div className={cn(ENTER, "text-xs text-muted-foreground")}>
              {footer}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default Login03;
