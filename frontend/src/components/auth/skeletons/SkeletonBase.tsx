import { cn } from "@/lib/utils";

export const OTP_SLOTS = [0, 1, 2, 3, 4, 5] as const;
export const RECOVERY_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export const SHOWCASE_ROWS = [0, 1, 2, 3] as const;
export const SHOWCASE_TRIPLE_ROWS = [0, 1, 2] as const;

export function SkeletonBlock({ className }: { className?: string }) {
  return <div aria-hidden className={cn("rounded-md bg-muted/15", className)} />;
}

export function SkeletonHeading({
  titleClassName = "h-8 w-44",
  line2ClassName = "w-3/4",
  lineClassName = "h-3.5",
}: {
  titleClassName?: string;
  line2ClassName?: string;
  lineClassName?: string;
}) {
  return (
    <div>
      <SkeletonBlock className={titleClassName} />
      <div className="mt-2 space-y-1.5">
        <SkeletonBlock className={cn("w-full", lineClassName)} />
        <SkeletonBlock className={cn(line2ClassName, lineClassName)} />
      </div>
    </div>
  );
}

export function SkeletonSegmentedTabs({
  leftWidth = "w-20",
  rightWidth = "w-14",
  tabClassName = "min-h-9 px-3",
  textHeightClassName = "h-3.5",
}: {
  leftWidth?: string;
  rightWidth?: string;
  tabClassName?: string;
  textHeightClassName?: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-2 p-1">
      <div
        className={cn(
          "flex items-center justify-center rounded-md border border-line bg-surface",
          tabClassName,
        )}
      >
        <SkeletonBlock className={cn(textHeightClassName, leftWidth)} />
      </div>
      <div className={cn("flex items-center justify-center rounded-md", tabClassName)}>
        <SkeletonBlock className={cn(textHeightClassName, rightWidth)} />
      </div>
    </div>
  );
}

export function SkeletonInputField({
  labelWidth = "w-20",
  hintWidth,
  placeholderWidth = "w-48",
  hasLeftIcon = false,
  hasRightIcon = false,
}: {
  labelWidth?: string;
  hintWidth?: string;
  placeholderWidth?: string;
  hasLeftIcon?: boolean;
  hasRightIcon?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      {hintWidth ? (
        <div className="flex items-center justify-between gap-2">
          <SkeletonBlock className={cn("h-3.5", labelWidth)} />
          <SkeletonBlock className={cn("h-3", hintWidth)} />
        </div>
      ) : (
        <SkeletonBlock className={cn("h-3.5", labelWidth)} />
      )}
      <div
        className={cn(
          "flex h-11 w-full items-center rounded-lg border border-line-strong bg-surface px-3.5",
          hasLeftIcon && "gap-2.5",
          hasRightIcon && "justify-between",
        )}
      >
        {hasLeftIcon ? <SkeletonBlock className="size-4 rounded" /> : null}
        <SkeletonBlock className={cn("h-3.5", placeholderWidth)} />
        {hasRightIcon ? <SkeletonBlock className="size-5 rounded" /> : null}
      </div>
    </div>
  );
}

export function SkeletonOtpSlots({ splitDash = false }: { splitDash?: boolean }) {
  if (splitDash) {
    return (
      <div className="flex items-center gap-2">
        {OTP_SLOTS.map((slot) => (
          <div key={slot} className="contents">
            {slot === 3 ? (
              <span className="h-0.5 w-2.5 shrink-0 rounded-full bg-line-strong" aria-hidden />
            ) : null}
            <div className="h-12 flex-1 rounded-lg border border-line-strong bg-surface" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-6 gap-2">
      {OTP_SLOTS.map((slot) => (
        <div key={slot} className="h-11 rounded-lg border border-line-strong bg-surface" />
      ))}
    </div>
  );
}

export function SkeletonSubmitButton({ labelWidth = "w-32" }: { labelWidth?: string }) {
  return (
    <div className="flex h-11 w-full items-center justify-center rounded-lg bg-accent/25">
      <SkeletonBlock className={cn("h-3.5 bg-white/35", labelWidth)} />
    </div>
  );
}
