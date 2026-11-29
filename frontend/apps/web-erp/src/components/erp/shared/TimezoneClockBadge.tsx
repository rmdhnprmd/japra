"use client";

import { useEffect, useState } from "react";

interface TimezoneClockBadgeProps {
  timezone: string;
  timezoneAbbr: string;
  title?: string;
}

function formatTime24Hour(timezone: string): string | null {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date());
  } catch {
    return null;
  }
}

/**
 * Displays the active branch/workspace timezone badge with a live 24-hour (hh:mm) clock.
 */
export function TimezoneClockBadge({
  timezone,
  timezoneAbbr,
  title,
}: TimezoneClockBadgeProps) {
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    const syncTime = () => {
      if (document.hidden) return;
      const next = formatTime24Hour(timezone);
      setTime((prev) => (prev === next ? prev : next));
    };

    const initialTimer = window.setTimeout(syncTime, 0);
    const intervalId = window.setInterval(syncTime, 10_000);
    document.addEventListener("visibilitychange", syncTime);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", syncTime);
    };
  }, [timezone]);

  return (
    <span
      title={title}
      className="inline-flex h-9 items-center rounded-full border border-line/80 bg-surface/85 px-3.5 font-mono text-[11px] font-medium tabular-nums text-ink shadow-xs backdrop-blur-sm"
    >
      <span>{time ? `${time} ${timezoneAbbr}` : timezoneAbbr}</span>
    </span>
  );
}
