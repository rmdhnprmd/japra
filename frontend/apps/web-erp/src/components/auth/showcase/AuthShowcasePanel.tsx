"use client";

import { memo } from "react";
import { Quote } from "lucide-react";
import "@/styles/auth.css";
import { ShowcaseCards } from "./ShowcaseCards";
import { DOT_GRID_STYLE, SHOWCASE_QUOTES, type ShowcaseVariant } from "./showcaseData";

export type { ShowcaseVariant };

export const AuthShowcasePanel = memo(function AuthShowcasePanel({
  variant,
  motionKey,
}: {
  variant: ShowcaseVariant;
  motionKey?: string;
}) {
  const meta = SHOWCASE_QUOTES[variant];

  return (
    <aside
      aria-label="JapraERP operational highlights"
      className="relative hidden min-w-0 overflow-hidden rounded-[14px] border border-line bg-[var(--band)] p-9 lg:flex lg:h-full lg:flex-col lg:justify-between"
    >
      {/* Dot grid matching new_japra.pen */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-60"
        style={DOT_GRID_STYLE}
      />

      {/* Top system status pill */}
      <div className="relative z-10 inline-flex w-fit items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-[12px] font-medium text-muted shadow-xs">
        <span className="relative flex size-2 shrink-0" aria-hidden>
          <span className="ping-dot absolute inline-flex size-full animate-ping rounded-full bg-positive opacity-60 motion-reduce:hidden" />
          <span className="relative inline-flex size-2 rounded-full bg-positive" />
        </span>
        <span>{meta.statusText}</span>
      </div>

      {/* Stacked preview cards */}
      <div
        key={motionKey ?? variant}
        className="relative z-10 mx-auto my-6 w-full max-w-[540px] space-y-4"
      >
        <ShowcaseCards variant={variant} />
      </div>

      {/* Customer testimonial */}
      <figure className="relative z-10 space-y-3">
        <Quote className="size-5 text-accent" aria-hidden />
        <blockquote className="text-[15.5px] leading-[1.45] font-medium text-ink">
          {meta.quote}
        </blockquote>
        <figcaption className="flex items-center gap-3 pt-1">
          <span className="flex size-8 items-center justify-center rounded-full border border-line bg-surface-2 font-mono text-[11px] font-semibold text-ink">
            {meta.initials}
          </span>
          <div className="text-left">
            <div className="text-[12.5px] font-semibold text-ink">{meta.name}</div>
            <div className="text-[11.5px] text-muted">{meta.role}</div>
          </div>
        </figcaption>
      </figure>
    </aside>
  );
});

