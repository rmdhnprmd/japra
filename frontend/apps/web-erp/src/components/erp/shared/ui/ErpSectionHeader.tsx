import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ErpSectionHeaderProps {
  /** Heading id, referenced by the parent section's `aria-labelledby`. */
  id: string;
  title: string;
  description?: ReactNode;
  /** Quiet trailing metadata such as a record count or subtotal. */
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/**
 * Standard in-sheet section heading: title with optional supporting line on the
 * left, quiet metadata and actions on the right.
 */
export function ErpSectionHeader({
  id,
  title,
  description,
  meta,
  actions,
  className,
}: ErpSectionHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-4 gap-y-2", className)}>
      <div className="min-w-0">
        <h2 id={id} className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 max-w-[68ch] text-xs leading-relaxed text-muted">{description}</p>
        ) : null}
      </div>
      {meta || actions ? (
        <div className="flex shrink-0 items-center gap-3">
          {meta ? <span className="text-xs tabular-nums text-muted">{meta}</span> : null}
          {actions}
        </div>
      ) : null}
    </div>
  );
}
