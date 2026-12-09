"use client";

import React, { useEffect, useRef, useState } from "react";
import { animate } from "motion/react";
import { cn } from "@/lib/utils";

export interface SpotlightNavItem {
  label: string;
  href: string;
}

export interface SpotlightNavbarProps {
  items: SpotlightNavItem[];
  className?: string;
  navClassName?: string;
  onItemClick?: (item: SpotlightNavItem, index: number) => void;
  defaultActiveIndex?: number;
  activeIndex?: number;
}

export function SpotlightNavbar({
  items,
  className,
  navClassName,
  onItemClick,
  defaultActiveIndex = 0,
  activeIndex: controlledActiveIndex,
}: SpotlightNavbarProps) {
  const navRef = useRef<HTMLElement>(null);
  const [internalActiveIndex, setInternalActiveIndex] =
    useState(defaultActiveIndex);
  const [hoverX, setHoverX] = useState<number | null>(null);

  const activeIndex = controlledActiveIndex ?? internalActiveIndex;

  const spotlightX = useRef(0);
  const ambienceX = useRef(0);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = nav.getBoundingClientRect();
      const x = e.clientX - rect.left;
      setHoverX(x);
      spotlightX.current = x;
      nav.style.setProperty("--spotlight-x", `${x}px`);
    };

    const handleMouseLeave = () => {
      setHoverX(null);
      const activeItem = nav.querySelector<HTMLElement>(
        `[data-index="${activeIndex}"]`
      );
      if (activeItem) {
        const navRect = nav.getBoundingClientRect();
        const itemRect = activeItem.getBoundingClientRect();
        const targetX = itemRect.left - navRect.left + itemRect.width / 2;

        animate(spotlightX.current, targetX, {
          type: "spring",
          stiffness: 200,
          damping: 22,
          onUpdate: (v) => {
            spotlightX.current = v;
            nav.style.setProperty("--spotlight-x", `${v}px`);
          },
        });
      }
    };

    nav.addEventListener("mousemove", handleMouseMove);
    nav.addEventListener("mouseleave", handleMouseLeave);

    return () => {
      nav.removeEventListener("mousemove", handleMouseMove);
      nav.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, [activeIndex]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    const syncAmbience = () => {
      const activeItem = nav.querySelector<HTMLElement>(
        `[data-index="${activeIndex}"]`
      );
      if (!activeItem) return;
      const navRect = nav.getBoundingClientRect();
      const itemRect = activeItem.getBoundingClientRect();
      const targetX = itemRect.left - navRect.left + itemRect.width / 2;

      animate(ambienceX.current, targetX, {
        type: "spring",
        stiffness: 220,
        damping: 24,
        onUpdate: (v) => {
          ambienceX.current = v;
          nav.style.setProperty("--ambience-x", `${v}px`);
        },
      });
    };

    syncAmbience();
    const ro = new ResizeObserver(syncAmbience);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [activeIndex, items.length]);

  const handleItemClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    item: SpotlightNavItem,
    index: number
  ) => {
    if (onItemClick) {
      e.preventDefault();
      if (controlledActiveIndex === undefined) {
        setInternalActiveIndex(index);
      }
      onItemClick(item, index);
      return;
    }

    if (controlledActiveIndex === undefined) {
      setInternalActiveIndex(index);
    }
  };

  return (
    <div className={cn("relative flex items-center justify-center", className)}>
      <nav
        ref={navRef}
        aria-label="Primary navigation"
        className={cn(
          "relative h-9 overflow-hidden rounded-full border border-zinc-200/90 bg-white/90 shadow-2xs backdrop-blur-md transition-colors duration-300",
          "[--ambience-color:rgba(0,0,0,0.85)] [--spotlight-color:rgba(0,0,0,0.09)]",
          "dark:border-neutral-800 dark:bg-neutral-950/90 dark:shadow-black/40",
          "dark:[--ambience-color:rgba(255,255,255,0.95)] dark:[--spotlight-color:rgba(255,255,255,0.16)]",
          navClassName
        )}
      >
        <ul className="relative z-10 flex h-full items-center gap-0.5 px-1.5">
          {items.map((item, idx) => (
            <li
              key={item.href + item.label}
              className="relative flex h-full items-center justify-center"
            >
              <a
                href={item.href}
                data-index={idx}
                onClick={(e) => handleItemClick(e, item, idx)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-200",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  activeIndex === idx
                    ? "text-black dark:text-white"
                    : "text-zinc-500 hover:text-black dark:text-zinc-400 dark:hover:text-white"
                )}
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>

        {/* Moving cursor spotlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] transition-opacity duration-300"
          style={{
            opacity: hoverX !== null ? 1 : 0,
            background:
              "radial-gradient(110px circle at var(--spotlight-x, 50%) 100%, var(--spotlight-color) 0%, transparent 55%)",
          }}
        />

        {/* Active item bottom ambience glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 z-[2] h-[2px] w-full transition-opacity duration-300"
          style={{
            opacity: activeIndex >= 0 ? 1 : 0,
            background:
              "radial-gradient(56px circle at var(--ambience-x, 50%) 0%, var(--ambience-color) 0%, transparent 100%)",
          }}
        />
      </nav>
    </div>
  );
}

export default SpotlightNavbar;
