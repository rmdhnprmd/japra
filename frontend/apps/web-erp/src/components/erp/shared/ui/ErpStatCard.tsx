import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ErpStatCardProps {
  label: string;
  badge?: ReactNode;
  aside?: ReactNode;
  value: ReactNode;
  valueClassName?: string;
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/**
 * Standard ERP KPI/summary card with uppercase mono eyebrow, display metric, and optional footer.
 */
export function ErpStatCard({
  label,
  badge,
  aside,
  value,
  valueClassName,
  footer,
  children,
  className,
}: ErpStatCardProps) {
  const renderedValue =
    typeof value === "string" || typeof value === "number" ? (
      <p className={cn("font-mono text-2xl font-semibold tabular-nums text-ink", valueClassName)}>
        {value}
      </p>
    ) : (
      value
    );

  const headerAndValue = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">{label}</p>
        {badge}
      </div>
      <div className="mt-2">{renderedValue}</div>
    </>
  );

  return (
    <div className={cn("rounded-2xl border border-line bg-surface p-4", className)}>
      {aside ? (
        <div className="flex items-center justify-between gap-3">
          <div>{headerAndValue}</div>
          {aside}
        </div>
      ) : (
        headerAndValue
      )}
      {children}
      {footer ? <p className="mt-1.5 text-[11px] text-muted">{footer}</p> : null}
    </div>
  );
}
