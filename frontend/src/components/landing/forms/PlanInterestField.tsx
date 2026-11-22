"use client";

import { cn } from "@/lib/utils";
import { DEMO_FORM_OPTIONS } from "../content/ctaContent";
import type { PlanInterest } from "../content/types";
import { ScrambleSlot, useScrambleHover } from "../primitives/ScrambleLink";

function PlanInterestOption({
  value,
  label,
  checked,
  onSelect,
}: {
  value: string;
  label: string;
  checked: boolean;
  onSelect: () => void;
}) {
  const { displayRef, handlePointerEnter } = useScrambleHover(label);

  return (
    <label
      onPointerEnter={handlePointerEnter}
      data-cursor-mode="morph"
      data-cursor-lavender={checked ? "true" : undefined}
      className={cn(
        "scramble-link group inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-sm border border-dotted px-3.5 py-2 font-mono text-xs uppercase tracking-[0.04em] transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
        checked
          ? "border-accent bg-accent-soft text-accent"
          : "border-line bg-[#121314] text-muted hover:border-line-strong hover:text-ink",
      )}
    >
      <input
        type="radio"
        name="plan_interest"
        value={value}
        checked={checked}
        onChange={onSelect}
        className="sr-only"
      />
      <ScrambleSlot label={label} displayRef={displayRef} />
    </label>
  );
}

export function PlanInterestField({
  value,
  onChange,
}: {
  value: PlanInterest;
  onChange: (plan: PlanInterest) => void;
}) {
  return (
    <fieldset>
      <legend className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-muted">
        Plan interest
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {DEMO_FORM_OPTIONS.planInterest.map((option) => (
          <PlanInterestOption
            key={option.value}
            value={option.value}
            label={option.label}
            checked={value === option.value}
            onSelect={() => onChange(option.value)}
          />
        ))}
      </div>
    </fieldset>
  );
}

