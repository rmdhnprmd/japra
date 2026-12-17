"use client";

import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface ErpRowExpandButtonProps {
  expanded: boolean;
  controlsId: string;
  ariaLabel: string;
  onToggle: () => void;
  className?: string;
}

/**
 * Compact chevron toggle button used in table rows with expandable detail panels.
 */
export function ErpRowExpandButton({
  expanded,
  controlsId,
  ariaLabel,
  onToggle,
  className,
}: ErpRowExpandButtonProps) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-controls={controlsId}
      aria-label={ariaLabel}
      onClick={onToggle}
      className={cn(
        "inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        className,
      )}
    >
      <ChevronDown
        className={cn(
          "size-3.5 duration-200 motion-safe:transition-transform",
          expanded && "rotate-180 text-ink",
        )}
        aria-hidden
      />
    </button>
  );
}
