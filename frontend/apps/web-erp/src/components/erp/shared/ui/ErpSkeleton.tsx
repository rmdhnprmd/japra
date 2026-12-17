import { cn } from "@/lib/utils";

interface ErpSkeletonProps {
  className?: string;
}

/**
 * Calm neutral loading placeholder block using surface-2 pulse tokens.
 */
export function ErpSkeleton({ className }: ErpSkeletonProps) {
  return (
    <div
      aria-hidden
      className={cn("animate-pulse rounded-md bg-surface-2", className)}
    />
  );
}

interface ErpSkeletonRowsProps {
  count?: number;
  rowClassName?: string;
  className?: string;
  ariaLabel?: string;
}

/**
 * Vertical stack of uniform skeleton rows for compact list and table loading states.
 */
export function ErpSkeletonRows({
  count = 3,
  rowClassName = "h-9 rounded-lg",
  className,
  ariaLabel = "Loading items",
}: ErpSkeletonRowsProps) {
  return (
    <div className={cn("space-y-2.5", className)} aria-busy="true" aria-label={ariaLabel}>
      {Array.from({ length: count }).map((_, index) => (
        <ErpSkeleton key={index} className={rowClassName} />
      ))}
    </div>
  );
}
