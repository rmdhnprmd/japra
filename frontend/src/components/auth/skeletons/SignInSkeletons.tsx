import {
  SHOWCASE_TRIPLE_ROWS,
  SkeletonBlock,
  SkeletonHeading,
  SkeletonInputField,
  SkeletonOtpSlots,
  SkeletonSegmentedTabs,
  SkeletonSubmitButton,
} from "./SkeletonBase";

export function AuthMethodTabsSkeleton() {
  return (
    <div role="status" aria-label="Loading sign-in methods" className="animate-pulse">
      <SkeletonSegmentedTabs leftWidth="w-20" rightWidth="w-14" />
    </div>
  );
}

export function EmailSignInSkeleton() {
  return (
    <div role="status" aria-label="Loading email sign-in" className="animate-pulse space-y-5">
      <SkeletonHeading titleClassName="h-8 w-44" line2ClassName="w-3/4" />

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <SkeletonBlock className="h-3.5 w-24" />
          <div className="h-4 w-24 rounded bg-tint-lavender/70" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {SHOWCASE_TRIPLE_ROWS.map((idx) => (
            <div
              key={idx}
              className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface px-2.5"
            >
              <SkeletonBlock className="size-4 rounded-full" />
              <SkeletonBlock className="h-3 w-12" />
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3" aria-hidden>
        <div className="h-px flex-1 bg-line" />
        <SkeletonBlock className="h-2.5 w-28" />
        <div className="h-px flex-1 bg-line" />
      </div>

      <div className="space-y-4">
        <SkeletonInputField labelWidth="w-20" placeholderWidth="w-48" />
        <SkeletonInputField
          labelWidth="w-16"
          hintWidth="w-24"
          placeholderWidth="w-32"
          hasRightIcon
        />

        <div className="flex items-center gap-2.5">
          <SkeletonBlock className="size-4 rounded" />
          <SkeletonBlock className="h-3.5 w-48" />
        </div>

        <SkeletonSubmitButton labelWidth="w-32" />
      </div>

      <div className="flex items-center justify-center pt-1">
        <SkeletonBlock className="h-3.5 w-56" />
      </div>
    </div>
  );
}

export function StaffIdSignInSkeleton() {
  return (
    <div role="status" aria-label="Loading staff sign-in" className="animate-pulse space-y-4">
      <SkeletonHeading titleClassName="h-8 w-56" line2ClassName="w-2/3" />

      <div className="space-y-3.5">
        <SkeletonInputField
          labelWidth="w-44"
          hintWidth="w-28"
          placeholderWidth="w-32"
          hasLeftIcon
        />
        <SkeletonInputField
          labelWidth="w-32"
          hintWidth="w-28"
          placeholderWidth="w-24"
          hasLeftIcon
        />

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <SkeletonBlock className="h-3.5 w-20" />
            <div className="grid h-7 w-44 grid-cols-2 gap-0.5 rounded-md border border-line bg-surface-2 p-0.5">
              <div className="rounded bg-transparent" />
              <div className="rounded bg-surface shadow-xs" />
            </div>
          </div>

          <SkeletonOtpSlots />

          <div className="flex items-center justify-between gap-2">
            <SkeletonBlock className="h-3 w-48" />
            <SkeletonBlock className="h-3 w-24" />
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-lg border border-line bg-surface p-3">
          <div className="size-8 shrink-0 rounded-md bg-tint-lavender/70" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <SkeletonBlock className="h-3.5 w-48" />
            <SkeletonBlock className="h-3 w-full" />
          </div>
        </div>

        <SkeletonSubmitButton labelWidth="w-32" />
      </div>

      <div className="flex justify-center">
        <SkeletonBlock className="h-3.5 w-52" />
      </div>
    </div>
  );
}

export function ForgotPasswordSkeleton() {
  return (
    <div role="status" aria-label="Loading password reset" className="animate-pulse space-y-5">
      <SkeletonHeading titleClassName="h-7 w-56" line2ClassName="w-5/6" />

      <div className="space-y-4">
        <SkeletonInputField labelWidth="w-20" placeholderWidth="w-48" hasLeftIcon />
        <SkeletonSubmitButton labelWidth="w-36" />
      </div>
    </div>
  );
}
