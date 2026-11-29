import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const OTP_SLOTS = [0, 1, 2, 3, 4, 5] as const;
export const RECOVERY_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export const SHOWCASE_ROWS = [0, 1, 2, 3] as const;
export const SHOWCASE_TRIPLE_ROWS = [0, 1, 2] as const;

export function SkeletonBlock({ className }: { className?: string }) {
  return <div aria-hidden className={cn("rounded-md bg-muted/15", className)} />;
}

export function SkeletonCard({
  ariaLabel,
  animate = true,
  className,
  children,
}: {
  ariaLabel?: string;
  animate?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role={ariaLabel ? "status" : undefined}
      aria-label={ariaLabel}
      className={cn(
        animate && "animate-pulse",
        "rounded-xl border border-line bg-surface p-5 shadow-[var(--shadow-glass)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SkeletonActionButton({
  variant = "outline",
  labelWidth = "w-28",
  className,
}: {
  variant?: "outline" | "primary" | "danger";
  labelWidth?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-10 items-center justify-center rounded-lg px-3",
        variant === "outline" && "border border-line-strong bg-surface",
        variant === "primary" && "bg-accent/25",
        variant === "danger" && "bg-danger/25",
        className,
      )}
    >
      <SkeletonBlock
        className={cn("h-3.5", variant !== "outline" && "bg-white/35", labelWidth)}
      />
    </div>
  );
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
  layout = "full",
  className,
}: {
  leftWidth?: string;
  rightWidth?: string;
  tabClassName?: string;
  textHeightClassName?: string;
  layout?: "full" | "inline";
  className?: string;
}) {
  if (layout === "inline") {
    return (
      <div
        className={cn(
          "grid h-7 w-44 grid-cols-2 gap-0.5 rounded-md border border-line bg-surface-2 p-0.5",
          className,
        )}
      >
        <div className="rounded bg-transparent" />
        <div className="rounded bg-surface shadow-xs" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-2 p-1",
        className,
      )}
    >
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

export function SkeletonStatusPill({ widthClass = "w-36" }: { widthClass?: string }) {
  return <div className={cn("h-6 rounded-full bg-tint-mint/60", widthClass)} />;
}

export function SkeletonSummaryList({
  rows = 4,
  leftWidthClass = "w-20",
  rightWidthClass = "w-36",
  extraTop,
  className,
}: {
  rows?: 3 | 4;
  leftWidthClass?: string;
  rightWidthClass?: string;
  extraTop?: ReactNode;
  className?: string;
}) {
  const items = rows === 3 ? SHOWCASE_TRIPLE_ROWS : SHOWCASE_ROWS;

  return (
    <div className={cn("space-y-2.5 rounded-lg border border-line bg-bg/60 p-3.5", className)}>
      {extraTop}
      {items.map((row) => (
        <div key={row} className="flex items-center justify-between gap-3">
          <SkeletonBlock className={cn("h-3", leftWidthClass)} />
          <SkeletonBlock className={cn("h-3", rightWidthClass)} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonInputField({
  labelWidth = "w-20",
  hintWidth,
  prefixWidth,
  placeholderWidth = "w-48",
  hasLeftIcon = false,
  hasRightIcon = false,
}: {
  labelWidth?: string;
  hintWidth?: string;
  prefixWidth?: string;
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
      {prefixWidth ? (
        <div className="flex h-11 overflow-hidden rounded-lg border border-line-strong bg-surface">
          <div className="inline-flex w-12 shrink-0 items-center justify-center border-r border-line bg-surface-2">
            <SkeletonBlock className={cn("h-3.5", prefixWidth)} />
          </div>
          <div className="flex flex-1 items-center px-3">
            <SkeletonBlock className={cn("h-3.5", placeholderWidth)} />
          </div>
        </div>
      ) : (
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
      )}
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

export function SkeletonCheckboxRow({
  labelWidth = "w-48",
  secondLineWidth,
}: {
  labelWidth?: string;
  secondLineWidth?: string;
}) {
  return (
    <div className={cn("flex gap-2.5", secondLineWidth ? "items-start" : "items-center")}>
      <SkeletonBlock className={cn("size-4 shrink-0 rounded", secondLineWidth && "mt-0.5")} />
      {secondLineWidth ? (
        <div className="min-w-0 flex-1 space-y-1.5">
          <SkeletonBlock className={cn("h-3", labelWidth)} />
          <SkeletonBlock className={cn("h-3", secondLineWidth)} />
        </div>
      ) : (
        <SkeletonBlock className={cn("h-3.5", labelWidth)} />
      )}
    </div>
  );
}

export function SkeletonStatusCardHeader({
  pillWidthClass = "w-36",
  metaWidthClass = "w-28",
}: {
  pillWidthClass?: string;
  metaWidthClass?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <SkeletonStatusPill widthClass={pillWidthClass} />
      <SkeletonBlock className={cn("h-3.5", metaWidthClass)} />
    </div>
  );
}

export function SkeletonFooterNote({ widthClass = "w-48" }: { widthClass?: string }) {
  return (
    <div className="flex justify-center">
      <SkeletonBlock className={cn("h-3.5", widthClass)} />
    </div>
  );
}

export function SkeletonDivider({ labelWidth = "w-28" }: { labelWidth?: string }) {
  return (
    <div className="flex items-center gap-3" aria-hidden>
      <div className="h-px flex-1 bg-line" />
      <SkeletonBlock className={cn("h-2.5", labelWidth)} />
      <div className="h-px flex-1 bg-line" />
    </div>
  );
}

export function SkeletonDangerBadge({ widthClass = "w-44" }: { widthClass?: string }) {
  return (
    <div
      className={cn("h-5 rounded border border-danger-border/60 bg-danger-soft/60", widthClass)}
    />
  );
}
