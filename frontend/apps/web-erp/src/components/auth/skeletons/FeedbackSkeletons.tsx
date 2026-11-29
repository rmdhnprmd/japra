import {
  SkeletonActionButton,
  SkeletonBlock,
  SkeletonCard,
  SkeletonDangerBadge,
  SkeletonHeading,
  SkeletonStatusCardHeader,
  SkeletonSummaryList,
} from "./SkeletonBase";

export function AuthErrorBannerSkeleton({
  variant = "standard",
}: {
  variant?: "standard" | "mfa-gate";
}) {
  if (variant === "mfa-gate") {
    return (
      <SkeletonCard ariaLabel="Loading security gate notice" className="mb-5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SkeletonDangerBadge widthClass="w-40" />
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
          <SkeletonActionButton variant="outline" labelWidth="w-28" className="flex-1" />
          <SkeletonActionButton variant="danger" labelWidth="w-24" className="flex-1" />
        </div>
      </SkeletonCard>
    );
  }

  return (
    <SkeletonCard ariaLabel="Loading error notice" className="mb-5 p-3.5 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <SkeletonDangerBadge widthClass="w-44" />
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
    </SkeletonCard>
  );
}

export function PostLoginPreviewSkeleton() {
  return (
    <SkeletonCard ariaLabel="Loading workspace routing" className="space-y-4">
      <SkeletonStatusCardHeader pillWidthClass="w-36" />

      <SkeletonHeading titleClassName="h-6 w-56" line2ClassName="w-2/3" />

      <SkeletonSummaryList rows={4} leftWidthClass="w-20" rightWidthClass="w-36" />

      <div className="space-y-2.5">
        <SkeletonActionButton variant="primary" labelWidth="w-36" className="w-full" />
        <div className="grid grid-cols-2 gap-2.5">
          <SkeletonActionButton variant="outline" labelWidth="w-16" className="px-3.5" />
          <SkeletonActionButton variant="outline" labelWidth="w-20" className="px-3.5" />
        </div>
      </div>
    </SkeletonCard>
  );
}
