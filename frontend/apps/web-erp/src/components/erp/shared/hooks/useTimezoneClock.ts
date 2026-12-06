"use client";

import { useEffect, useState } from "react";

export interface TimezoneClockSnapshot {
  dateLabel: string;
  timeLabel: string;
}

export interface UseTimezoneClockOptions {
  locale?: string;
  refreshIntervalMs?: number;
}

export function formatTimezoneClockSnapshot(
  timezone: string,
  locale = "en-GB",
): TimezoneClockSnapshot | null {
  try {
    const now = new Date();
    const dateParts = new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      weekday: "short",
      day: "numeric",
      month: "short",
    }).formatToParts(now);

    const weekday = dateParts.find((part) => part.type === "weekday")?.value;
    const day = dateParts.find((part) => part.type === "day")?.value;
    const month = dateParts.find((part) => part.type === "month")?.value;

    const timeLabel = new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(now);

    if (!weekday || !day || !month) return null;
    return {
      dateLabel: `${weekday}, ${day} ${month}`,
      timeLabel,
    };
  } catch {
    return null;
  }
}

/**
 * Returns a hydration-safe live date and 24-hour clock snapshot for an IANA timezone.
 */
export function useTimezoneClock(
  timezone: string,
  options: UseTimezoneClockOptions = {},
): TimezoneClockSnapshot | null {
  const { locale = "en-GB", refreshIntervalMs = 10_000 } = options;
  const [snapshot, setSnapshot] = useState<TimezoneClockSnapshot | null>(null);

  useEffect(() => {
    const syncTime = () => {
      if (document.hidden) return;
      const next = formatTimezoneClockSnapshot(timezone, locale);
      setSnapshot((prev) =>
        prev && next && prev.dateLabel === next.dateLabel && prev.timeLabel === next.timeLabel
          ? prev
          : next,
      );
    };

    const initialTimer = window.setTimeout(syncTime, 0);
    const intervalId = window.setInterval(syncTime, refreshIntervalMs);
    document.addEventListener("visibilitychange", syncTime);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", syncTime);
    };
  }, [timezone, locale, refreshIntervalMs]);

  return snapshot;
}
