"use client";

import { cn } from "@/lib/utils";
import { useTimezoneClock } from "../hooks/useTimezoneClock";
import { ErpSolidIcon } from "../ui/ErpSolidIcon";

export interface TimezoneClockBadgeProps {
  timezone: string;
  timezoneAbbr?: string;
  label?: string;
  locale?: string;
  compact?: boolean;
  title?: string;
  className?: string;
}

/**
 * Displays the active branch/workspace date, live 24-hour clock, and timezone label.
 */
export function TimezoneClockBadge({
  timezone,
  timezoneAbbr,
  label = "Today",
  locale = "en-GB",
  compact = false,
  title,
  className,
}: TimezoneClockBadgeProps) {
  const snapshot = useTimezoneClock(timezone, { locale });

  return (
    <div
      title={title}
      className={cn("inline-flex shrink-0 items-center gap-2.5 select-none", className)}
    >
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full border border-line/70 bg-surface text-ink shadow-xs transition-[width,height] duration-200 ease-out",
          compact ? "size-9 lg:size-8" : "size-10",
        )}
        aria-hidden
      >
        <ErpSolidIcon
          name="clock"
          solid={false}
          className={cn(
            "transition-[width,height] duration-200 ease-out",
            compact ? "size-4 lg:size-3.5" : "size-[18px]",
          )}
        />
      </span>
      <div className="flex flex-col justify-center leading-tight">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-normal text-muted">
          <span>{label}</span>
          {timezoneAbbr ? (
            <>
              <span className="text-muted/60" aria-hidden>
                ·
              </span>
              <span className="font-mono text-[10px] font-medium tracking-[0.02em] text-muted/90">
                {timezoneAbbr}
              </span>
            </>
          ) : null}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 font-medium tracking-[-0.015em] text-ink tabular-nums transition-[font-size] duration-200 ease-out",
            compact ? "text-[14px] lg:text-[13px]" : "text-[14.5px]",
          )}
        >
          {snapshot ? (
            <>
              <span>{snapshot.dateLabel}</span>
              <span className="text-muted/65" aria-hidden>
                ·
              </span>
              <span>{snapshot.timeLabel}</span>
            </>
          ) : (
            <span className="text-muted/50">--:--</span>
          )}
        </span>
      </div>
    </div>
  );
}
