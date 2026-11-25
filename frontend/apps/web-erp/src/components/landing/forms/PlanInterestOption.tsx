"use client";

import { cn } from "@/lib/utils";
import { BlueprintMarkers, type BlueprintNodeSpec } from "../primitives/BlueprintGrid";
import { ScrambleSlot, useScrambleHover } from "../primitives/ScrambleLink";

export function PlanInterestOption({
  value,
  label,
  checked,
  hasRightBorder,
  nodes,
  onSelect,
}: {
  value: string;
  label: string;
  checked: boolean;
  hasRightBorder: boolean;
  nodes?: readonly BlueprintNodeSpec[];
  onSelect: () => void;
}) {
  const { displayRef, handlePointerEnter } = useScrambleHover(label);

  return (
    <label
      onPointerEnter={handlePointerEnter}
      data-cursor-mode="morph"
      data-cursor-lavender={checked ? "true" : undefined}
      className={cn(
        "scramble-link group relative flex min-h-[4.25rem] cursor-pointer flex-col justify-between p-2.5 transition-colors duration-150 has-[:focus-visible]:z-10 has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-[#f8fcfd] sm:min-h-[4.75rem] sm:p-3.5",
        hasRightBorder && "bp-border-r",
        checked
          ? "bp-lavender-tile"
          : "bg-transparent text-[var(--nc-strong)] hover:bg-white/[0.04]",
      )}
    >
      <BlueprintMarkers nodes={nodes} />
      <input
        type="radio"
        name="plan_interest"
        value={value}
        checked={checked}
        onChange={onSelect}
        className="sr-only"
      />
      <div className="flex items-start justify-end">
        <span
          aria-hidden="true"
          className={cn(
            "mt-0.5 size-1.5 shrink-0 transition-colors",
            checked
              ? "bg-[#121314]"
              : "border border-solid border-[var(--nc-border)] group-hover:border-[var(--nc-fg)]",
          )}
        />
      </div>
      <span className="font-display mt-3 text-[0.8125rem] leading-none font-semibold tracking-[-0.02em] sm:text-[0.9375rem]">
        <ScrambleSlot label={label} displayRef={displayRef} />
      </span>
    </label>
  );
}

