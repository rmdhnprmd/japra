"use client";

import { memo } from "react";
import { cn } from "@/lib/utils";

const CONNECTOR_PATHS = {
  "hub-to-core": {
    desktopSolid: "M 0 34 C 30 34, 46 42, 80 42",
    desktopDashed: "M 0 62 C 30 62, 46 54, 80 54",
    mobileSolid: "M 36 0 C 36 18, 42 30, 42 48",
    mobileDashed: "M 60 0 C 60 18, 54 30, 54 48",
  },
  "core-to-report": {
    desktopSolid: "M 0 42 C 28 42, 48 32, 80 32",
    desktopDashed: "M 0 54 C 28 54, 48 64, 80 64",
    mobileSolid: "M 42 0 C 42 18, 34 30, 34 48",
    mobileDashed: "M 54 0 C 54 18, 62 30, 62 48",
  },
} as const;

type ConnectorProps = {
  variant: "hub-to-core" | "core-to-report";
  viewport: "both" | "desktop" | "mobile";
};

export const FlowConnector = memo(function FlowConnector({ variant, viewport }: ConnectorProps) {
  const paths = CONNECTOR_PATHS[variant];
  const isHubToCore = variant === "hub-to-core";
  const showDesktop = viewport === "both" || viewport === "desktop";
  const showMobile = viewport === "both" || viewport === "mobile";

  return (
    <div data-hero-conn aria-hidden className="flex items-center justify-center">
      {/* Desktop horizontal curved dual stream (hub-to-core is drawn continuously from the hub SVG) */}
      {showDesktop ? (
        isHubToCore ? (
          <div className="hidden h-24 w-20 lg:block" />
        ) : (
          <div className="relative hidden h-24 w-20 lg:block">
            <svg viewBox="0 0 80 96" className="size-full overflow-visible" fill="none">
              <path
                d={paths.desktopSolid}
                stroke="var(--accent)"
                strokeOpacity="0.85"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
              <path
                d={paths.desktopDashed}
                stroke="var(--border-strong)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                strokeLinecap="round"
              />
            </svg>
            <span className="hero-motion-anim flow-core-report-desktop-solid pointer-events-none absolute top-0 left-0 -mt-[3px] -ml-[3px] size-1.5 rounded-full bg-accent" />
            <span className="hero-motion-anim flow-core-report-desktop-dashed pointer-events-none absolute top-0 left-0 -mt-[3px] -ml-[3px] size-1.5 rounded-full bg-positive" />
          </div>
        )
      ) : null}

      {/* Mobile & tablet vertical curved dual stream */}
      {showMobile ? (
        <div className="relative mx-auto h-12 w-24 lg:hidden">
          <svg viewBox="0 0 96 48" className="size-full overflow-visible" fill="none">
            <path
              d={paths.mobileSolid}
              stroke="var(--accent)"
              strokeOpacity="0.85"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <path
              d={paths.mobileDashed}
              stroke="var(--border-strong)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />
          </svg>
          <span
            className={cn(
              "hero-motion-anim pointer-events-none absolute top-0 left-0 -mt-[3px] -ml-[3px] size-1.5 rounded-full bg-accent",
              isHubToCore ? "flow-hub-core-mobile-solid" : "flow-core-report-mobile-solid",
            )}
          />
          <span
            className={cn(
              "hero-motion-anim pointer-events-none absolute top-0 left-0 -mt-[3px] -ml-[3px] size-1.5 rounded-full bg-positive",
              isHubToCore ? "flow-hub-core-mobile-dashed" : "flow-core-report-mobile-dashed",
            )}
          />
        </div>
      ) : null}
    </div>
  );
});

