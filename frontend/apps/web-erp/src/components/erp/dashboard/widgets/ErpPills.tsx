import { cn } from "@/lib/utils";
import { ErpSolidIcon } from "../../shared/ui/ErpSolidIcon";
import { ErpStatusBadge } from "../../shared/ui/ErpStatusBadge";

export type ErpPillTone = "lavender" | "mint" | "peach";

interface ErpTonePillProps {
  tone?: ErpPillTone;
  className?: string;
  children: React.ReactNode;
}

/**
 * Compact monospace metric/status pill shared across dashboard cards and gauges.
 */
export function ErpTonePill({
  tone = "lavender",
  className,
  children,
}: ErpTonePillProps) {
  return (
    <ErpStatusBadge
      tone={tone}
      className={cn("shrink-0 text-[10.5px] font-medium", className)}
    >
      {children}
    </ErpStatusBadge>
  );
}

interface ErpCardActionPillProps {
  label?: string;
  className?: string;
}

/**
 * Non-interactive pill indicator rendered inside clickable dashboard card Links.
 */
export function ErpCardActionPill({
  label = "Open",
  className,
}: ErpCardActionPillProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-ink transition group-hover:border-line-strong",
        className,
      )}
    >
      <span>{label}</span>
      <ErpSolidIcon
        name="arrowRight"
        solid={false}
        className="size-3 transition-transform group-hover:translate-x-0.5"
      />
    </span>
  );
}
