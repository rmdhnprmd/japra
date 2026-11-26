import { SHOWCASE_ROWS, SkeletonBlock, SkeletonHeading } from "./SkeletonBase";

export function AuthErrorBannerSkeleton({
  variant = "standard",
}: {
  variant?: "standard" | "mfa-gate";
}) {
  if (variant === "mfa-gate") {
    return (
      <div
        role="status"
        aria-label="Loading security gate notice"
        className="mb-5 animate-pulse rounded-xl border border-line bg-surface p-4 shadow-[var(--shadow-glass)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="h-5 w-40 rounded border border-danger-border/60 bg-danger-soft/60" />
          <SkeletonBlock className="h-3.5 w-28" />
        </div>

        <SkeletonBlock className="mt-3 h-4 w-3/4" />
        <SkeletonBlock className="mt-2 h-3 w-full" />
        <SkeletonBlock className="mt-1.5 h-3 w-5/6" />

        <div className="mt-3 rounded-lg border border-warning/25 bg-tint-peach/50 p-3">
          <SkeletonBlock className="h-3.5 w-52" />
          <SkeletonBlock className="mt-1.5 h-3 w-full" />
          <SkeletonBlock className="mt-1 h-3 w-4/5" />
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <div className="flex min-h-10 flex-1 items-center justify-center rounded-lg border border-line-strong bg-surface px-3">
            <SkeletonBlock className="h-3.5 w-28" />
          </div>
          <div className="flex min-h-10 flex-1 items-center justify-center rounded-lg bg-danger/25 px-3">
            <SkeletonBlock className="h-3.5 w-24 bg-white/30" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-label="Loading error notice"
      className="mb-5 animate-pulse rounded-xl border border-line bg-surface p-3.5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="h-5 w-44 rounded border border-danger-border/60 bg-danger-soft/60" />
        <SkeletonBlock className="size-6 rounded" />
      </div>

      <div className="mt-2.5 rounded-lg border border-danger/30 bg-danger-soft/50 p-3">
        <div className="flex items-start gap-2.5">
          <SkeletonBlock className="mt-0.5 size-4 shrink-0 rounded" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <SkeletonBlock className="h-3.5 w-48" />
            <SkeletonBlock className="h-3 w-full" />
            <SkeletonBlock className="h-3 w-4/5" />
          </div>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-surface-2 px-2.5 py-1.5">
        <SkeletonBlock className="h-3 w-36" />
        <SkeletonBlock className="h-3 w-24" />
      </div>
    </div>
  );
}

export function PostLoginPreviewSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading workspace routing"
      className="animate-pulse space-y-4 rounded-xl border border-line bg-surface p-5 shadow-[var(--shadow-glass)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="h-6 w-36 rounded-full bg-tint-mint/60" />
        <SkeletonBlock className="h-3.5 w-28" />
      </div>

      <SkeletonHeading titleClassName="h-6 w-56" line2ClassName="w-2/3" />

      <div className="space-y-2.5 rounded-lg border border-line bg-bg/60 p-3.5">
        {SHOWCASE_ROWS.map((row) => (
          <div key={row} className="flex items-center justify-between gap-3">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-3 w-36" />
          </div>
        ))}
      </div>

      <div className="space-y-2.5">
        <div className="flex min-h-10 w-full items-center justify-center rounded-lg bg-accent/25 px-4">
          <SkeletonBlock className="h-3.5 w-36 bg-white/35" />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex min-h-10 items-center justify-center rounded-lg border border-line-strong bg-surface px-3.5">
            <SkeletonBlock className="h-3.5 w-16" />
          </div>
          <div className="flex min-h-10 items-center justify-center rounded-lg border border-line-strong bg-surface px-3.5">
            <SkeletonBlock className="h-3.5 w-20" />
          </div>
        </div>
      </div>
    </div>
  );
}
