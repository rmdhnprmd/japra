"use client";

import { useEffect, useState, type MouseEvent } from "react";
import { scrollToY } from "../motion/scroll-control";
import { PixelXMarker } from "../primitives/BlueprintGrid";
import { ScrambleLink } from "../primitives/ScrambleLink";

function formatJakartaTime(): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date());
  } catch {
    return "00:00:00";
  }
}

function PixelArrowUpIcon() {
  return (
    <svg
      viewBox="0 0 11 11"
      width="11"
      height="11"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className="shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5"
    >
      <rect x="5" y="1" width="1" height="9" fill="currentColor" />
      <rect x="4" y="2" width="3" height="1" fill="currentColor" />
      <rect x="3" y="3" width="1" height="1" fill="currentColor" />
      <rect x="7" y="3" width="1" height="1" fill="currentColor" />
      <rect x="2" y="4" width="1" height="1" fill="currentColor" />
      <rect x="8" y="4" width="1" height="1" fill="currentColor" />
    </svg>
  );
}

/**
 * Minimal top utility seam for LandingFooter:
 * live Jakarta (UTC+7) tabular time and smooth back-to-top trigger.
 */
export function FooterTelemetryBar() {
  const [timecode, setTimecode] = useState<string>("--:--:--");

  useEffect(() => {
    const update = () => {
      if (!document.hidden) {
        setTimecode(formatJakartaTime());
      }
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleBackToTop = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    scrollToY(0, 0.9);
  };

  return (
    <div className="relative flex flex-wrap items-center justify-between gap-4 border-t border-r border-b border-l border-solid border-[var(--nc-border)] px-6 py-3.5 sm:px-8">
      <PixelXMarker corner="tl" />
      <PixelXMarker corner="tr" />
      <PixelXMarker corner="bl" mode="tee-right" />
      <PixelXMarker corner="br" mode="tee-left" />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 font-mono text-[0.75rem] uppercase tracking-[0.06em] text-[#2c1e38]">
        <span className="inline-flex items-center gap-2 text-[#121314]">
          <span className="inline-block size-1.5 bg-[#121314]" aria-hidden="true" />
          All systems operational
        </span>
        <span className="tabular-nums">
          Jakarta · <span className="text-[#121314]">{timecode} WIB</span>
        </span>
      </div>

      <ScrambleLink
        href="#main"
        label="Back to top"
        hoverInk
        cursorMode="morph"
        onClick={handleBackToTop}
        className="-mx-2 inline-flex min-h-8 items-center gap-2 rounded-md px-2 font-mono text-[0.75rem] font-medium uppercase tracking-[0.06em] text-[#2c1e38] motion-reduce:hover:text-[#121314]"
      >
        <PixelArrowUpIcon />
      </ScrambleLink>
    </div>
  );
}
