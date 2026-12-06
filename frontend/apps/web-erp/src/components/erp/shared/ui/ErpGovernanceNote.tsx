import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type ErpGovernanceNoteTone = "accent" | "warning" | "danger" | "muted";

interface ErpGovernanceNoteProps {
  icon: LucideIcon;
  title: ReactNode;
  children: ReactNode;
  tone?: ErpGovernanceNoteTone;
  aside?: ReactNode;
  className?: string;
}

const TONE_ICON_CLASS: Record<ErpGovernanceNoteTone, string> = {
  accent: "text-accent",
  warning: "text-warning",
  danger: "text-danger",
  muted: "text-muted",
};

/**
 * Quiet-luxury unboxed governance or approval notice used across split sheets,
 * dossier rails, and sheet modals. Uses clean typographic hierarchy instead of
 * heavy bordered alert cards.
 */
export function ErpGovernanceNote({
  icon: Icon,
  title,
  children,
  tone = "accent",
  aside,
  className,
}: ErpGovernanceNoteProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon
          className={cn("mt-0.5 size-4 shrink-0", TONE_ICON_CLASS[tone])}
          aria-hidden
        />
        <div className="min-w-0 space-y-0.5 text-[11.5px] leading-relaxed text-muted">
          <p className="font-medium text-ink">{title}</p>
          <div>{children}</div>
        </div>
      </div>
      {aside ? (
        <div className="shrink-0 pl-6 sm:pl-0 sm:text-right">{aside}</div>
      ) : null}
    </div>
  );
}
