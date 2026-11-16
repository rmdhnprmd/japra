import {
  RECOVERY_SLOTS,
  SkeletonBlock,
  SkeletonHeading,
  SkeletonOtpSlots,
  SkeletonSegmentedTabs,
  SkeletonSubmitButton,
} from "./SkeletonBase";

export function TwoFactorChallengeSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading two-factor verification"
      className="animate-pulse space-y-5"
    >
      <div className="h-7 w-64 rounded-full border border-line bg-surface-2" />

      <SkeletonHeading titleClassName="h-8 w-60" line2ClassName="w-4/5" />

      <SkeletonSegmentedTabs leftWidth="w-28" rightWidth="w-24" tabClassName="min-h-9 px-2.5" />

      <div className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <SkeletonBlock className="h-3.5 w-44" />
            <SkeletonBlock className="h-3.5 w-24" />
          </div>
          <SkeletonOtpSlots splitDash />
        </div>

        <div className="flex items-center gap-2.5">
          <SkeletonBlock className="size-4 rounded" />
          <SkeletonBlock className="h-3.5 w-60" />
        </div>

        <SkeletonSubmitButton labelWidth="w-32" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5">
        <SkeletonBlock className="h-3.5 w-40" />
        <SkeletonBlock className="h-3.5 w-24" />
      </div>
    </div>
  );
}

export function TwoFactorSetupSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading two-factor setup"
      className="animate-pulse space-y-4 rounded-xl border border-line bg-surface p-5 shadow-[var(--shadow-glass)]"
    >
      <div className="h-9 w-full rounded-lg border border-accent/20 bg-tint-lavender/60" />

      <SkeletonHeading titleClassName="h-6 w-64" line2ClassName="w-3/4" lineClassName="h-3" />

      <SkeletonSegmentedTabs
        leftWidth="w-28"
        rightWidth="w-24"
        tabClassName="min-h-8 px-2"
        textHeightClassName="h-3"
      />

      <div className="flex flex-col gap-3 rounded-lg border border-line bg-bg/50 p-3 sm:flex-row sm:items-center">
        <div className="size-24 shrink-0 rounded-md border border-line bg-surface" />
        <div className="min-w-0 flex-1 space-y-2">
          <SkeletonBlock className="h-3 w-36" />
          <div className="h-8 w-full rounded-md border border-line bg-surface" />
          <SkeletonBlock className="h-2.5 w-44" />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <SkeletonBlock className="h-3.5 w-48" />
          <SkeletonBlock className="h-3.5 w-24" />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {RECOVERY_SLOTS.map((slot) => (
            <div key={slot} className="h-7 rounded-[5px] border border-line bg-bg/50" />
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <SkeletonBlock className="h-3.5 w-48" />
          <SkeletonBlock className="h-3 w-24" />
        </div>
        <SkeletonOtpSlots />
      </div>

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
        <div className="flex min-h-10 flex-1 items-center justify-center rounded-lg border border-line-strong bg-surface px-3">
          <SkeletonBlock className="h-3.5 w-28" />
        </div>
        <div className="flex min-h-10 flex-1 items-center justify-center rounded-lg bg-accent/25 px-3">
          <SkeletonBlock className="h-3.5 w-32 bg-white/35" />
        </div>
      </div>
    </div>
  );
}
