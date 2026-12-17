"use client";

import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface InventoryExtraLinesPillProps {
  extraCount: number;
  expanded: boolean;
  controlsId: string;
  onToggle: () => void;
}

/**
 * Compact expandable pill badge indicating additional SKU lines in inventory tables.
 */
export function InventoryExtraLinesPill({
  extraCount,
  expanded,
  controlsId,
  onToggle,
}: InventoryExtraLinesPillProps) {
  return (
    <ErpButton
      variant="surface"
      size="xs"
      rounded="full"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-controls={controlsId}
      className="shrink-0 px-2 py-0.5 text-[10px] text-muted hover:text-ink"
    >
      +{extraCount} more
    </ErpButton>
  );
}
