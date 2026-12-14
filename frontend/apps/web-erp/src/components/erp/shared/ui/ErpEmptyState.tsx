import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ErpEmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** `panel` draws its own hairline frame; `plain` sits inside an existing surface. */
  variant?: "panel" | "plain";
  className?: string;
}

/**
 * Empty state that teaches the next step: what belongs here and how to add it.
 */
export function ErpEmptyState({
  icon: Icon,
  title,
  description,
  actions,
  variant = "panel",
  className,
}: ErpEmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center px-6 py-12 text-center",
        variant === "panel" && "rounded-[var(--erp-r-tile)] border border-dashed border-line",
        className,
      )}
    >
      {Icon ? (
        <span className="mb-4 grid size-10 place-items-center rounded-[var(--erp-r-squircle)] bg-surface-2 text-muted">
          <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
        </span>
      ) : null}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description ? (
        <p className="mt-1.5 max-w-[52ch] text-xs leading-relaxed text-muted">{description}</p>
      ) : null}
      {actions ? (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
