"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";

type BillingCycle = "monthly" | "annual";

interface PricingTier {
  id: string;
  name: string;
  badge?: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  annualSavings?: number;
  footnote: string;
  features: string[];
  ctaLabel: string;
  ctaHref: string;
  featured?: boolean;
}

const PRICING_TIERS: PricingTier[] = [
  {
    id: "starter",
    name: "Essential",
    description:
      "For solo contractors and small teams organizing their first clients and jobs.",
    monthlyPrice: 0,
    annualPrice: 0,
    footnote: "Free forever, no credit card required",
    features: [
      "Up to 25 active customers & jobs",
      "Visual Month / Week / Day job calendar",
      "Branded quotations & GST invoice PDFs",
      "Light & dark monochrome workspace",
    ],
    ctaLabel: "Start for free",
    ctaHref: "/signup",
  },
  {
    id: "pro",
    name: "Pro",
    badge: "Most Popular",
    description:
      "For growing service businesses that need fast billing, receipts, and zero drift.",
    monthlyPrice: 999,
    annualPrice: 799,
    annualSavings: 2400,
    footnote: "Billed ₹9,588/yr",
    features: [
      "Unlimited customers, jobs & quotations",
      "1-click Quote → GST Invoice conversion",
      "Immutable company branding & GSTIN snapshots",
      "Partial payments, receipts & CSV/PDF reports",
      "Priority email & onboarding support",
    ],
    ctaLabel: "Start Pro plan",
    ctaHref: "/signup",
    featured: true,
  },
  {
    id: "scale",
    name: "Scale",
    description:
      "For multi-crew operations requiring full financial visibility and governance.",
    monthlyPrice: 2499,
    annualPrice: 1999,
    annualSavings: 6000,
    footnote: "Billed ₹23,988/yr",
    features: [
      "Everything in Pro with unlimited volume",
      "Multi-currency aging & receivable reports",
      "Strict PostgreSQL RLS tenant isolation",
      "Complete payment reversal audit logs",
      "Dedicated onboarding & SLA support",
    ],
    ctaLabel: "Talk to our team",
    ctaHref: "/signup",
  },
];

function formatPrice(amount: number) {
  return amount.toLocaleString("en-IN");
}

const E_REVEAL = [0.16, 1, 0.3, 1] as const;

export default function LiquidGlassPricing() {
  const [cycle, setCycle] = useState<BillingCycle>("annual");
  const reduceMotion = useReducedMotion() ?? false;
  const isAnnual = cycle === "annual";

  return (
    <section
      id="pricing"
      className="relative overflow-hidden py-12 sm:py-16"
    >
      {/* Subtle architectural dot backdrop */}
      <div
        aria-hidden="true"
        className="mono-grid-bg pointer-events-none absolute inset-0 opacity-50 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_40%,#000_30%,transparent_100%)]"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-8">
        {/* Centered Header */}
        <div className="mx-auto max-w-2xl text-center">
          <motion.span
            initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.972 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.06, ease: E_REVEAL }}
            className="inline-flex items-center rounded-full border border-zinc-200/90 bg-white/80 px-3.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-zinc-600 shadow-sm backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-950/80 dark:text-zinc-400"
          >
            Plans &amp; Pricing
          </motion.span>

          {/* Behaviour A: Masked line rise */}
          <h1 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-black sm:text-5xl sm:leading-[1.08] dark:text-white">
            <span className="block overflow-hidden pt-[0.12em] -mt-[0.12em] pb-[0.06em]">
              <motion.span
                className="block will-change-transform"
                initial={reduceMotion ? false : { y: "105%" }}
                animate={{ y: "0%" }}
                transition={{ duration: 1.05, delay: 0.12, ease: E_REVEAL }}
              >
                Scale at your own pace,
              </motion.span>
            </span>
            <span className="block overflow-hidden pt-[0.12em] -mt-[0.12em] pb-[0.08em]">
              <motion.span
                className="block will-change-transform"
                initial={reduceMotion ? false : { y: "105%" }}
                animate={{ y: "0%" }}
                transition={{ duration: 1.05, delay: 0.22, ease: E_REVEAL }}
              >
                with zero billing surprises.
              </motion.span>
            </span>
          </h1>

          {/* Behaviour B: Lift + focus pull */}
          <motion.p
            initial={
              reduceMotion
                ? false
                : { opacity: 0, y: 14, filter: "blur(4px)" }
            }
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.85, delay: 0.58, ease: E_REVEAL }}
            className="mt-4 text-sm leading-relaxed text-zinc-600 will-change-transform sm:text-base dark:text-zinc-400"
          >
            Start free and upgrade as your operations grow. Switch between
            monthly and annual billing to save 20%.
          </motion.p>

          {/* Behaviour C: Settle on Liquid Glass Billing Toggle Capsule */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.972 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.76, ease: E_REVEAL }}
            className="mt-8 flex flex-col items-center"
          >
            <div
              role="group"
              aria-label="Billing cycle"
              className="relative inline-grid grid-cols-2 items-center rounded-full border border-zinc-200/90 bg-zinc-100/80 p-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.06)] backdrop-blur-xl dark:border-neutral-800 dark:bg-neutral-900/80 dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.5)]"
            >
              {(["monthly", "annual"] as const).map((option) => {
                const active = cycle === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setCycle(option)}
                    aria-pressed={active}
                    className={`relative z-10 flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-5 py-2 text-xs font-medium transition-colors duration-200 ${
                      active
                        ? "text-black dark:text-white"
                        : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="liquid-glass-billing-pill"
                        transition={
                          reduceMotion
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 360, damping: 28 }
                        }
                        className="absolute inset-0 -z-10 rounded-full border border-white/80 bg-white/95 shadow-[0_6px_20px_-4px_rgba(0,0,0,0.14),inset_0_1px_1px_rgba(255,255,255,1)] backdrop-blur-md dark:border-white/15 dark:bg-white/[0.12] dark:shadow-[0_8px_24px_-6px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,255,255,0.22)]"
                      />
                    )}
                    <span>{option === "monthly" ? "Monthly" : "Annual"}</span>
                    {option === "annual" && (
                      <span className="rounded-full bg-black px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white dark:bg-white dark:text-black">
                        -20%
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="mt-2.5 text-[11px] text-zinc-500 dark:text-zinc-500">
              Click the capsule to switch billing cycle
            </p>
          </motion.div>
        </div>

        {/* 3-Tier Liquid Glass Pricing Cards */}
        <div className="mt-12 grid items-stretch gap-6 lg:grid-cols-3">
          {PRICING_TIERS.map((tier, idx) => {
            const price = isAnnual ? tier.annualPrice : tier.monthlyPrice;
            const isFeatured = Boolean(tier.featured);

            return (
              <motion.div
                key={tier.id}
                initial={
                  reduceMotion ? false : { opacity: 0, y: 16, scale: 0.98 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.72,
                  delay: 0.84 + idx * 0.08,
                  ease: E_REVEAL,
                }}
                className={`relative flex flex-col justify-between overflow-hidden rounded-3xl border p-7 backdrop-blur-xl transition-all duration-300 sm:p-8 ${
                  isFeatured
                    ? "border-black/80 bg-white/90 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.18),inset_0_1px_1px_rgba(255,255,255,0.9)] lg:-my-3 lg:py-10 dark:border-white/40 dark:bg-white/[0.05] dark:shadow-[0_28px_70px_-20px_rgba(0,0,0,0.9),inset_0_1px_1px_rgba(255,255,255,0.16)]"
                    : "border-zinc-200/90 bg-white/75 shadow-[0_12px_36px_-18px_rgba(0,0,0,0.08),inset_0_1px_1px_rgba(255,255,255,0.8)] hover:border-zinc-300 dark:border-neutral-800/90 dark:bg-white/[0.025] dark:shadow-[0_16px_40px_-20px_rgba(0,0,0,0.75),inset_0_1px_1px_rgba(255,255,255,0.08)] dark:hover:border-neutral-700"
                }`}
              >
                {/* Top Liquid Glass Specular Highlight */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/70 to-transparent dark:from-white/[0.06] dark:to-transparent"
                />

                <div className="relative">
                  {/* Tier Header */}
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-semibold tracking-tight text-black dark:text-white">
                      {tier.name}
                    </h3>
                    {tier.badge && (
                      <span className="rounded-full border border-zinc-200 bg-zinc-100/90 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-black backdrop-blur-md dark:border-white/20 dark:bg-white/10 dark:text-white">
                        {tier.badge}
                      </span>
                    )}
                  </div>

                  <p className="mt-2 min-h-[40px] text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {tier.description}
                  </p>

                  {/* Animated Price Readout */}
                  <div className="mt-6 border-b border-zinc-200/80 pb-6 dark:border-neutral-800/80">
                    <div className="flex items-baseline gap-1">
                      <span className="font-mono text-sm font-medium text-zinc-500 dark:text-zinc-400">
                        ₹
                      </span>
                      <div className="relative h-11 overflow-hidden">
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span
                            key={`${tier.id}-${cycle}`}
                            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
                            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                            className="inline-block font-mono text-4xl font-bold tracking-tight tabular-nums text-black dark:text-white"
                          >
                            {formatPrice(price)}
                          </motion.span>
                        </AnimatePresence>
                      </div>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        /mo
                      </span>
                    </div>

                    <div className="mt-2 flex min-h-[22px] flex-wrap items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span>
                        {tier.monthlyPrice === 0
                          ? tier.footnote
                          : isAnnual
                          ? tier.footnote
                          : "Billed monthly, cancel anytime"}
                      </span>
                      {isAnnual && tier.annualSavings && (
                        <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-black dark:border-white/15 dark:bg-white/10 dark:text-white">
                          Save ₹{formatPrice(tier.annualSavings)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Feature Checklist */}
                  <ul className="mt-6 space-y-3">
                    {tier.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2.5 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300"
                      >
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-black dark:text-white" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* CTA Button */}
                <div className="relative mt-8">
                  <Link
                    href={tier.ctaHref}
                    className={`flex w-full items-center justify-center rounded-xl px-4 py-2.5 text-xs font-semibold transition-all duration-200 ${
                      isFeatured
                        ? "bg-black text-white shadow-md shadow-black/15 hover:opacity-88 dark:bg-white dark:text-black dark:shadow-white/10"
                        : "border border-zinc-300 bg-white/90 text-black hover:border-black hover:bg-zinc-50 dark:border-neutral-700 dark:bg-white/[0.04] dark:text-white dark:hover:border-white dark:hover:bg-white/[0.08]"
                    }`}
                  >
                    {tier.ctaLabel}
                  </Link>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
