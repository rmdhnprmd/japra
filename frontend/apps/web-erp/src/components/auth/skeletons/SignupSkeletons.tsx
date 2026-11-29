import { AuthErrorBannerSkeleton } from "./FeedbackSkeletons";
import {
  SkeletonBlock,
  SkeletonCard,
  SkeletonCheckboxRow,
  SkeletonFooterNote,
  SkeletonHeading,
  SkeletonInputField,
  SkeletonStatusCardHeader,
  SkeletonSubmitButton,
  SkeletonSummaryList,
} from "./SkeletonBase";

const STRENGTH_BARS = [0, 1, 2, 3] as const;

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

        <SkeletonInputField labelWidth="w-32" prefixWidth="w-6" placeholderWidth="w-32" />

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

        <SkeletonCheckboxRow labelWidth="w-full" secondLineWidth="w-2/3" />

        <SkeletonSubmitButton labelWidth="w-40" />
      </div>

      <SkeletonFooterNote widthClass="w-48" />
    </div>
  );
}

export function SignupHandoffSkeleton() {
  return (
    <SkeletonCard ariaLabel="Loading workspace handoff" className="space-y-4">
      <SkeletonStatusCardHeader pillWidthClass="w-32" />

      <SkeletonHeading titleClassName="h-6 w-52" line2ClassName="w-3/4" />

      <SkeletonSummaryList rows={3} leftWidthClass="w-20" rightWidthClass="w-40" />

      <SkeletonSubmitButton labelWidth="w-32" />
    </SkeletonCard>
  );
}
