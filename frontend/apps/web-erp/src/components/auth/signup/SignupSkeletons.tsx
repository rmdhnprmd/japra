import { AuthErrorBannerSkeleton } from "../skeletons/FeedbackSkeletons";
import {
  SkeletonBlock,
  SkeletonHeading,
  SkeletonInputField,
  SkeletonSubmitButton,
} from "../skeletons/SkeletonBase";

const STRENGTH_BARS = [0, 1, 2, 3] as const;
const HANDOFF_ROWS = [0, 1, 2] as const;

export function SignupFormSkeleton({ showErrorBanner = false }: { showErrorBanner?: boolean }) {
  return (
    <div role="status" aria-label="Loading sign-up form" className="animate-pulse space-y-5">
      <div>
        <div className="mb-3 inline-flex h-6 w-56 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3">
          <SkeletonBlock className="size-3 rounded-full" />
          <SkeletonBlock className="h-2.5 w-44" />
        </div>
        <SkeletonHeading titleClassName="h-8 w-72" line2ClassName="w-4/5" />
      </div>

      {showErrorBanner ? <AuthErrorBannerSkeleton variant="standard" /> : null}

      <div className="space-y-3.5">
        <SkeletonInputField labelWidth="w-20" placeholderWidth="w-32" />
        <SkeletonInputField labelWidth="w-20" hintWidth="w-28" placeholderWidth="w-48" />

        <div className="space-y-1.5">
          <SkeletonBlock className="h-3.5 w-32" />
          <div className="flex h-11 overflow-hidden rounded-lg border border-line-strong bg-surface">
            <div className="inline-flex w-12 shrink-0 items-center justify-center border-r border-line bg-surface-2">
              <SkeletonBlock className="h-3.5 w-6" />
            </div>
            <div className="flex flex-1 items-center px-3">
              <SkeletonBlock className="h-3.5 w-32" />
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <SkeletonInputField labelWidth="w-16" placeholderWidth="w-40" hasRightIcon />
          <div className="grid grid-cols-4 gap-1.5" aria-hidden>
            {STRENGTH_BARS.map((bar) => (
              <div key={bar} className="h-1 rounded-full bg-muted/15" />
            ))}
          </div>
        </div>

        <div className="flex min-h-[54px] items-center justify-between gap-3 rounded-lg border border-line bg-surface-2/70 px-3.5 py-2.5">
          <div className="flex items-center gap-2.5">
            <SkeletonBlock className="size-4 rounded-full" />
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3 w-32" />
              <SkeletonBlock className="h-2.5 w-44" />
            </div>
          </div>
          <SkeletonBlock className="h-4 w-16 rounded" />
        </div>

        <div className="flex items-start gap-2.5">
          <SkeletonBlock className="mt-0.5 size-4 shrink-0 rounded" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <SkeletonBlock className="h-3 w-full" />
            <SkeletonBlock className="h-3 w-2/3" />
          </div>
        </div>

        <SkeletonSubmitButton labelWidth="w-40" />
      </div>

      <div className="flex justify-center">
        <SkeletonBlock className="h-3.5 w-48" />
      </div>
    </div>
  );
}

export function SignupHandoffSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading workspace handoff"
      className="animate-pulse space-y-4 rounded-xl border border-line bg-surface p-5 shadow-[var(--shadow-glass)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="h-6 w-32 rounded-full bg-tint-mint/60" />
        <SkeletonBlock className="h-3.5 w-28" />
      </div>

      <SkeletonHeading titleClassName="h-6 w-52" line2ClassName="w-3/4" />

      <div className="space-y-2.5 rounded-lg border border-line bg-bg/60 p-3.5">
        {HANDOFF_ROWS.map((row) => (
          <div key={row} className="flex items-center justify-between gap-3">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-3 w-40" />
          </div>
        ))}
      </div>

      <SkeletonSubmitButton labelWidth="w-32" />
    </div>
  );
}

