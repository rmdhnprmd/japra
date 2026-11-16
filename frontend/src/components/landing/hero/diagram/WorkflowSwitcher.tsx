"use client";

import { memo } from "react";
import { cn } from "@/lib/utils";
import type { HeroWorkflow } from "../../content/types";

type WorkflowSwitcherProps = {
  workflows: readonly HeroWorkflow[];
  activeIndex: number;
  routeSummary: string;
  onSelectWorkflow: (index: number) => void;
};

export const WorkflowSwitcher = memo(function WorkflowSwitcher({
  workflows,
  activeIndex,
  routeSummary,
  onSelectWorkflow,
}: WorkflowSwitcherProps) {
  return (
    <div
      data-intro="stage-footer"
      className="relative z-10 mt-2 flex flex-col items-start gap-2.5 px-2 pb-4 sm:px-3"
    >
      <p
        aria-live="polite"
        className="mono-tag flex min-h-[3rem] w-full items-center text-[11.5px] leading-4 text-muted sm:min-h-6"
      >
        <span>
          <span className="font-semibold text-ink">Active flow:</span>{" "}
          {routeSummary}
        </span>
      </p>

      <div
        role="group"
        aria-label="Role workflows"
        className="flex flex-wrap gap-1.5"
      >
        {workflows.map((wf, idx) => {
          const selected = idx === activeIndex;
          return (
            <button
              key={wf.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelectWorkflow(idx)}
              className={cn(
                "mono-tag min-h-8 rounded-sm border border-dotted px-2.5 py-1 text-[10.5px] uppercase tracking-[0.04em] transition-colors",
                selected
                  ? "border-accent/55 bg-accent-soft font-medium text-accent"
                  : "border-line bg-[#16181b]/75 text-muted hover:border-line-strong hover:text-ink",
              )}
            >
              {wf.label}
            </button>
          );
        })}
      </div>
    </div>
  );
});

