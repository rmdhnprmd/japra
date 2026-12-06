import { cn } from "@/lib/utils";

export interface ErpLegendDotProps {
  /** CSS color string or CSS custom property (e.g. `var(--erp-lime)`). */
  color: string;
  shape?: "circle" | "square";
  size?: "sm" | "md";
  className?: string;
}

/**
 * Tiny color swatch dot/square shared by charts, gauges, legend items, and queue rows.
 */
export function ErpLegendDot({
  color,
  shape = "circle",
  size = "sm",
  className,
}: ErpLegendDotProps) {
  return (
    <span
      className={cn(
        "inline-block shrink-0",
        size === "sm" ? "size-2" : "size-2.5",
        shape === "circle" ? "rounded-full" : "rounded-[2px]",
        className,
      )}
      style={{ backgroundColor: color }}
      aria-hidden
    />
  );
}
