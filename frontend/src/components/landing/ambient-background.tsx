import * as React from "react";

export function AmbientBackground() {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0 transform-gpu" aria-hidden="true">
      {/* Indigo Aurora - Scaled and optimized for mobile screens to eliminate GPU compositing lag */}
      <div
        className="absolute -top-20 -left-20 sm:-top-40 sm:-left-40 w-[260px] h-[260px] sm:w-[520px] sm:h-[520px] rounded-full bg-indigo-600/20 blur-[60px] sm:blur-[140px] lp-aurora will-change-transform"
        style={{ "--lp-delay": "0ms" } as React.CSSProperties}
      />
      {/* Emerald Aurora */}
      <div
        className="absolute top-1/3 -right-20 sm:-right-40 w-[240px] h-[240px] sm:w-[480px] sm:h-[480px] rounded-full bg-emerald-500/15 blur-[60px] sm:blur-[140px] lp-aurora will-change-transform"
        style={{ "--lp-delay": "4000ms" } as React.CSSProperties}
      />
      {/* Amber Aurora */}
      <div
        className="absolute bottom-0 left-1/4 sm:left-1/3 w-[260px] h-[260px] sm:w-[500px] sm:h-[500px] rounded-full bg-amber-500/10 blur-[60px] sm:blur-[150px] lp-aurora will-change-transform"
        style={{ "--lp-delay": "8000ms" } as React.CSSProperties}
      />
    </div>
  );
}
