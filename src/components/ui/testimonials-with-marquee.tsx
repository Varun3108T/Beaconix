"use client";

import { cn } from "@/lib/utils";
import {
  TestimonialCard,
  type TestimonialAuthor,
} from "@/components/ui/testimonial-card";

export interface TestimonialsSectionProps {
  id?: string;
  eyebrow?: string;
  title: string;
  description: string;
  testimonials: Array<{
    author: TestimonialAuthor;
    text: string;
    href?: string;
  }>;
  className?: string;
}

export function TestimonialsSection({
  id,
  eyebrow,
  title,
  description,
  testimonials,
  className,
}: TestimonialsSectionProps) {
  return (
    <section
      id={id}
      className={cn(
        "bg-[#fafafa] px-0 py-20 text-black sm:py-24 dark:bg-black dark:text-white",
        className
      )}
    >
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-10 text-center sm:gap-14">
        <div className="flex flex-col items-center gap-3 px-4 sm:gap-4">
          {eyebrow && (
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
              {eyebrow}
            </p>
          )}
          <h2 className="max-w-2xl text-3xl font-semibold tracking-tight leading-tight text-black sm:text-4xl dark:text-white">
            {title}
          </h2>
          <p className="max-w-xl text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-zinc-400">
            {description}
          </p>
        </div>

        <div className="relative flex w-full flex-col items-center justify-center overflow-hidden">
          <div className="group flex w-full flex-row overflow-hidden p-2 [--duration:42s] [--gap:1rem] [gap:var(--gap)]">
            {[0, 1].map((trackIndex) => (
              <div
                key={trackIndex}
                aria-hidden={trackIndex === 1 || undefined}
                className="animate-marquee flex shrink-0 flex-row justify-around [gap:var(--gap)] group-hover:[animation-play-state:paused]"
              >
                {testimonials.map((testimonial, i) => (
                  <TestimonialCard
                    key={`${trackIndex}-${i}`}
                    {...testimonial}
                  />
                ))}
              </div>
            ))}
          </div>

          <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-1/4 bg-gradient-to-r from-[#fafafa] to-transparent sm:block dark:from-black" />
          <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/4 bg-gradient-to-l from-[#fafafa] to-transparent sm:block dark:from-black" />
        </div>
      </div>
    </section>
  );
}

export default TestimonialsSection;
