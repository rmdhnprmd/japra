"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { EXPLAINER } from "../../content/explainerContent";
import { ScrambleSlot, useScrambleHover } from "../../primitives/ScrambleLink";

type ComparisonMode = "after" | "before";

function ComparisonModeButton({
  label,
  active,
  activeClassName,
  dataCursorLavender,
  onClick,
}: {
  label: string;
  active: boolean;
  activeClassName: string;
  dataCursorLavender?: "true";
  onClick: () => void;
}) {
  const { displayRef, handlePointerEnter } = useScrambleHover(label);

  return (
    <button
      type="button"
      aria-pressed={active}
      data-cursor-mode="morph"
      data-cursor-lavender={dataCursorLavender}
      onClick={onClick}
      onPointerEnter={handlePointerEnter}
      className={cn(
        "scramble-link group font-mono cursor-pointer px-3.5 py-1.5 text-[11px] font-medium tracking-[0.06em] uppercase transition-colors",
        active ? activeClassName : "text-[#afb8c2] hover:text-[#f8fcfd]",
      )}
    >
      <ScrambleSlot label={label} displayRef={displayRef} />
    </button>
  );
}

export function ExplainerComparison() {
  const [mode, setMode] = useState<ComparisonMode>("after");
  const isAfter = mode === "after";

  return (
    <div className="flex h-full flex-col justify-between">
      {/* Top Mode Switch Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-dotted border-[var(--nc-border)] pb-5">
        <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-[var(--nc-muted)] uppercase">
          Comparison Mode
        </span>
        <div
          role="group"
          aria-label="Operational comparison mode"
          className="inline-flex border border-[var(--nc-border)] bg-[#0c0d0e] p-1"
        >
          <ComparisonModeButton
            label="With JapraERP"
            active={isAfter}
            activeClassName="bg-[#d591fe] text-[#121314]"
            dataCursorLavender={isAfter ? "true" : undefined}
            onClick={() => setMode("after")}
          />
          <ComparisonModeButton
            label="Before JapraERP"
            active={!isAfter}
            activeClassName="bg-[#f8fcfd] text-[#121314]"
            onClick={() => setMode("before")}
          />
        </div>
      </div>

      {/* Central Stat Showcase */}
      <div className="my-7 border-b border-dotted border-[var(--nc-border)] pb-7">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <p
            className={cn(
              "font-display text-[clamp(3rem,6vw,4.75rem)] leading-none font-semibold tracking-[-0.04em]",
              isAfter ? "text-[#d591fe]" : "text-[#afb8c2]",
            )}
          >
            {isAfter ? "100%" : "0%"}
          </p>
          <p className="font-mono max-w-[34ch] text-xs leading-relaxed text-[var(--nc-muted)]">
            {isAfter
              ? "Balanced ACID journals, sub-10ms checkout & 24 automated SoD checks."
              : "Unified real-time sync — manual end-of-night CSV & spreadsheet re-keying."}
          </p>
        </div>
      </div>

      {/* 3 Synchronized Comparison Rows */}
      <ol className="grid gap-4">
        {EXPLAINER.rows.map((row, idx) => {
          const active = isAfter ? row.after : row.before;
          const inactive = isAfter ? row.before : row.after;
          return (
            <li
              key={row.before.title}
              className="border border-dotted border-[var(--nc-border)] bg-[#16171a] p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      "grid size-5 shrink-0 place-items-center",
                      isAfter
                        ? "bg-[#d591fe] text-[#121314]"
                        : "bg-[#2a2d33] text-[#fbbf24]",
                    )}
                  >
                    {isAfter ? (
                      <Check className="size-3.5" aria-hidden />
                    ) : (
                      <X className="size-3.5" aria-hidden />
                    )}
                  </span>
                  <h3 className="font-display text-[1.0625rem] font-semibold tracking-[-0.015em] text-[var(--nc-strong)]">
                    {active.title}
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-[var(--nc-muted)]">
                  0{idx + 1}
                </span>
              </div>

              <p className="font-mono mt-2.5 text-[0.8125rem] leading-[1.68] text-[var(--nc-fg)]">
                {active.body}
              </p>

              <p className="font-mono mt-3 border-t border-dotted border-[var(--nc-border)] pt-2 text-[11px] text-[var(--nc-muted)]">
                {isAfter ? `Replaces: ${inactive.title}` : `Solved with JapraERP: ${inactive.title}`}
              </p>
              <span className="sr-only">
                {isAfter ? `Before JapraERP: ${inactive.body}` : `With JapraERP: ${inactive.body}`}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

