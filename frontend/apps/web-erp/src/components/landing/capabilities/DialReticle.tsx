"use client";

/** Static reticle pointer icons hoisted outside render to avoid re-creation on activeIndex updates. */
const LEFT_POINTER_ICON = (
  <svg viewBox="0 0 6 10" className="size-2.5 shrink-0 text-accent" fill="currentColor">
    <path d="M0 0L6 5L0 10V0Z" />
  </svg>
);

const RIGHT_POINTER_ICON = (
  <svg viewBox="0 0 6 10" className="size-2.5 shrink-0 text-accent" fill="currentColor">
    <path d="M6 0L0 5L6 10V0Z" />
  </svg>
);

export function DialReticle({
  activeIndex,
  itemsCount,
  activeDetail,
}: {
  activeIndex: number;
  itemsCount: number;
  activeDetail: string;
}) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-1/2 z-0 flex h-[84px] -translate-y-1/2 items-center justify-between bg-[radial-gradient(62%_130%_at_50%_50%,var(--accent-soft),transparent_78%)] px-3 sm:h-[104px] sm:px-6 lg:h-[120px]"
    >

      {/* Left inward pointer + counter */}
      <div className="flex items-center gap-3 sm:gap-5">
        {LEFT_POINTER_ICON}
        <span className="mono-tag hidden text-xs uppercase tracking-[0.06em] tabular-nums md:inline">
          <span className="font-semibold text-accent">{activeIndex + 1}</span>
          <span className="text-muted"> of {itemsCount}</span>
        </span>
      </div>

      {/* Right detail spec + inward pointer */}
      <div className="flex items-center gap-3 sm:gap-5">
        <span className="mono-tag hidden text-right text-xs font-medium uppercase tracking-[0.05em] text-ink md:inline">
          {activeDetail}
        </span>
        {RIGHT_POINTER_ICON}
      </div>
    </div>
  );
}

