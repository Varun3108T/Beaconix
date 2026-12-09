"use client";

import { cn } from "@/lib/utils";

export interface TestimonialAuthor {
  name: string;
  handle: string;
  initials: string;
  avatar?: string;
}

export interface TestimonialCardProps {
  author: TestimonialAuthor;
  text: string;
  href?: string;
  className?: string;
}

export function TestimonialCard({
  author,
  text,
  href,
  className,
}: TestimonialCardProps) {
  const Card = href ? "a" : "div";

  return (
    <Card
      {...(href ? { href, target: "_blank", rel: "noreferrer" } : {})}
      className={cn(
        "flex flex-col rounded-2xl border border-zinc-200/90",
        "bg-gradient-to-b from-white to-zinc-50/80 dark:border-neutral-800 dark:from-[#111111] dark:to-[#0a0a0a]",
        "p-5 text-start sm:p-6",
        "hover:border-zinc-300 dark:hover:border-neutral-700",
        "w-[300px] shrink-0 sm:w-[330px]",
        "transition-colors duration-300",
        className
      )}
    >
      <div className="flex items-center gap-3">
        {author.avatar ? (
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-zinc-200 bg-zinc-100 dark:border-neutral-700 dark:bg-neutral-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={author.avatar}
              alt={author.name}
              loading="lazy"
              className="h-full w-full object-cover object-top"
            />
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-950 text-xs font-semibold tracking-tight text-white dark:border-neutral-700 dark:bg-white dark:text-black"
          >
            {author.initials}
          </div>
        )}
        <div className="flex flex-col items-start">
          <h3 className="text-sm font-semibold leading-tight text-black dark:text-white">
            {author.name}
          </h3>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {author.handle}
          </p>
        </div>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
        {text}
      </p>
    </Card>
  );
}
