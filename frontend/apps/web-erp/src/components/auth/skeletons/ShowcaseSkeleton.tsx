import { DOT_GRID_STYLE, type ShowcaseVariant } from "../showcase/showcaseData";
import { SHOWCASE_ROWS, SHOWCASE_TRIPLE_ROWS, SkeletonBlock } from "./SkeletonBase";

export function AuthShowcasePanelSkeleton({ variant }: { variant: ShowcaseVariant }) {
  return (
    <aside
      aria-label="Loading operational highlights"
      className="relative hidden min-w-0 overflow-hidden rounded-[14px] border border-line bg-[var(--band)] p-9 lg:flex lg:h-full lg:flex-col lg:justify-between"
    >
      {/* Dot grid matching AuthShowcasePanel */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-60"
        style={DOT_GRID_STYLE}
      />

      {/* Top status pill skeleton */}
      <div className="relative z-10 inline-flex h-8 w-72 animate-pulse items-center gap-2 rounded-full border border-line bg-surface px-3.5 shadow-xs">
        <SkeletonBlock className="size-2 shrink-0 rounded-full bg-positive/40" />
        <SkeletonBlock className="h-3 w-52" />
      </div>

      {/* Stacked preview cards skeleton */}
      <div className="relative z-10 mx-auto my-6 w-full max-w-[540px] animate-pulse space-y-4">
        <div className="w-[82%] rounded-xl border border-line bg-surface p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <SkeletonBlock className="h-3 w-40" />
            <SkeletonBlock className="h-3 w-16" />
          </div>

          {variant === "auth-01" ? (
            <>
              <div className="mt-2.5 flex items-center gap-2.5">
                <SkeletonBlock className="h-7 w-28" />
                <div className="h-5 w-14 rounded-full bg-tint-mint/60" />
              </div>
              <SkeletonBlock className="mt-3 h-14 w-full rounded-lg" />
            </>
          ) : null}

          {variant === "auth-02" ? (
            <>
              <div className="mt-2.5 flex items-center gap-2.5">
                <SkeletonBlock className="h-7 w-28" />
                <div className="h-5 w-28 rounded-full bg-tint-mint/60" />
              </div>
              <div className="mt-3 space-y-2 border-t border-line pt-3">
                {SHOWCASE_TRIPLE_ROWS.map((row) => (
                  <div key={row} className="flex items-center justify-between gap-2">
                    <SkeletonBlock className="h-3 w-36" />
                    <SkeletonBlock className="h-3 w-16" />
                  </div>
                ))}
              </div>
            </>
          ) : null}

          {variant === "auth-03" ? (
            <div className="mt-3 space-y-2">
              {SHOWCASE_TRIPLE_ROWS.map((row) => (
                <div
                  key={row}
                  className="flex h-9 items-center justify-between gap-2 rounded-lg border border-line bg-bg/60 px-3"
                >
                  <SkeletonBlock className="h-3 w-44" />
                  <SkeletonBlock className="h-3 w-14" />
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="relative z-10 ml-auto w-[86%] rounded-xl border border-line bg-surface p-5 shadow-[var(--shadow-glass)]">
          <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
            <SkeletonBlock className="h-4 w-44" />
            <div className="h-5 w-20 rounded-full bg-tint-mint/60" />
          </div>
          <div className="mt-3 space-y-2.5">
            {SHOWCASE_ROWS.map((row) => (
              <SkeletonBlock key={row} className="h-3.5 w-full" />
            ))}
          </div>
        </div>
      </div>

      {/* Bottom quote figure skeleton */}
      <div className="relative z-10 animate-pulse space-y-3">
        <SkeletonBlock className="size-5 rounded" />
        <div className="space-y-2">
          <SkeletonBlock className="h-4 w-full" />
          <SkeletonBlock className="h-4 w-4/5" />
        </div>
        <div className="flex items-center gap-3 pt-1">
          <SkeletonBlock className="size-8 rounded-full border border-line bg-surface-2" />
          <div className="space-y-1.5">
            <SkeletonBlock className="h-3.5 w-28" />
            <SkeletonBlock className="h-3 w-44" />
          </div>
        </div>
      </div>
    </aside>
  );
}

