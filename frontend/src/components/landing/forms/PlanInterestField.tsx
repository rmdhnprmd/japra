"use client";

import { cn } from "@/lib/utils";
import { DEMO_FORM_OPTIONS } from "../content/ctaContent";
import type { PlanInterest } from "../content/types";
import { BlueprintMarkers, type BlueprintNodeSpec } from "../primitives/BlueprintGrid";
import { PlanInterestOption } from "./PlanInterestOption";

function getPlanTileNodes(index: number, total: number): readonly BlueprintNodeSpec[] {
  const nodes: BlueprintNodeSpec[] = [];
  if (index === 0) {
    nodes.push({ corner: "tl", mode: "tee-right" });
  }
  if (index < total - 1) {
    nodes.push(
      { corner: "tr", mode: "tee-down" },
      { corner: "br", mode: "tee-up" },
    );
  } else {
    nodes.push({ corner: "tr", mode: "tee-left" });
  }
  return nodes;
}

export function PlanInterestField({
  value,
  onChange,
  cellClassName,
  nodes,
}: {
  value: PlanInterest;
  onChange: (plan: PlanInterest) => void;
  cellClassName?: string;
  nodes?: readonly BlueprintNodeSpec[];
}) {
  const options = DEMO_FORM_OPTIONS.planInterest;

  return (
    <fieldset className={cn("relative flex flex-col justify-between", cellClassName)}>
      <BlueprintMarkers nodes={nodes} />
      <legend className="sr-only">Plan interest</legend>
      <div className="px-5 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-3">
        <span
          aria-hidden="true"
          className="block font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--nc-muted)]"
        >
          Plan interest
        </span>
      </div>
      <div className="bp-border-t relative grid flex-1 grid-cols-3">
        {options.map((option, idx) => (
          <PlanInterestOption
            key={option.value}
            value={option.value}
            label={option.label}
            checked={value === option.value}
            hasRightBorder={idx < options.length - 1}
            nodes={getPlanTileNodes(idx, options.length)}
            onSelect={() => onChange(option.value)}
          />
        ))}
      </div>
    </fieldset>
  );
}
