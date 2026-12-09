"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

type BeaconixLogoProps = {
  className?: string;
};

/**
 * Beaconix sculpted angular prism mark — matches the isometric core emblem,
 * with crisp metallic bevel gradients adapted for both light and dark themes.
 */
export default function BeaconixLogo({ className }: BeaconixLogoProps) {
  const uid = useId().replace(/:/g, "");
  const lightGradId = `beaconix-prism-light-${uid}`;
  const darkGradId = `beaconix-prism-dark-${uid}`;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex h-7 w-7 shrink-0 items-center justify-center",
        className
      )}
    >
      {/* Light theme obsidian-graphite metallic prism */}
      <svg
        viewBox="0 0 100 100"
        className="h-full w-full dark:hidden"
        fill="none"
      >
        <defs>
          <linearGradient id={lightGradId} x1="12%" y1="12%" x2="88%" y2="88%">
            <stop offset="0%" stopColor="#52525b" />
            <stop offset="48%" stopColor="#18181b" />
            <stop offset="100%" stopColor="#09090b" />
          </linearGradient>
        </defs>
        <polygon
          points="12,30 60,18 46,47 88,43 60,78 40,84"
          fill={`url(#${lightGradId})`}
          stroke="#09090b"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <polygon
          points="27,36 49,31 41,58"
          fill="#fafafa"
          stroke="#27272a"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>

      {/* Dark theme silver-slate metallic prism */}
      <svg
        viewBox="0 0 100 100"
        className="hidden h-full w-full dark:block"
        fill="none"
      >
        <defs>
          <linearGradient id={darkGradId} x1="12%" y1="12%" x2="88%" y2="88%">
            <stop offset="0%" stopColor="#e4e4e7" />
            <stop offset="48%" stopColor="#71717a" />
            <stop offset="100%" stopColor="#27272a" />
          </linearGradient>
        </defs>
        <polygon
          points="12,30 60,18 46,47 88,43 60,78 40,84"
          fill={`url(#${darkGradId})`}
          stroke="rgba(255,255,255,0.68)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <polygon
          points="27,36 49,31 41,58"
          fill="#09090b"
          stroke="rgba(255,255,255,0.38)"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
