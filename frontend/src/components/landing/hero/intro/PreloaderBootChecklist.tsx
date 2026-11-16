"use client";

import type { RefObject } from "react";
import { Check } from "lucide-react";
import { STATUS_INIT } from "./heroIntroTimeline";

const BOOT_STEPS = [
  { index: "01", label: "Double-entry journal lock", tag: "DR = CR" },
  { index: "02", label: "PSAK 202 COGS & branch POS", tag: "SYNC" },
  { index: "03", label: "24 SoD guardrails & audit hash", tag: "LOCKED" },
] as const;

type PreloaderBootChecklistProps = {
  stageBadgeRef: RefObject<HTMLSpanElement | null>;
  statusRef: RefObject<HTMLParagraphElement | null>;
  step0Ref: RefObject<HTMLLIElement | null>;
  step1Ref: RefObject<HTMLLIElement | null>;
  step2Ref: RefObject<HTMLLIElement | null>;
};

export function PreloaderBootChecklist({
  stageBadgeRef,
  statusRef,
  step0Ref,
  step1Ref,
  step2Ref,
}: PreloaderBootChecklistProps) {
  const stepRefs = [step0Ref, step1Ref, step2Ref];

  return (
    <div data-preloader-item className="lg:col-span-6">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="font-mono text-[11px] tracking-[0.12em] text-[#d591fe] uppercase">
          00 // SYSTEM INITIALIZATION
        </span>
        <span className="h-3 w-px bg-[var(--nc-border)]" aria-hidden />
        <span
          ref={stageBadgeRef}
          className="font-mono border border-dotted border-[var(--nc-border)] bg-[#16181b] px-2 py-0.5 text-[11px] tracking-[0.08em] text-[#afb8c2] uppercase tabular"
        >
          STAGE 01 / 03
        </span>
      </div>

      <p
        ref={statusRef}
        className="mt-3 min-h-[2.2em] font-display text-[clamp(1.5rem,3.3vw,2.625rem)] leading-[1.04] font-semibold tracking-[-0.03em] text-[#f8fcfd] uppercase"
      >
        {STATUS_INIT}
      </p>

      <ul className="mt-5 divide-y divide-dotted divide-[var(--nc-border)] border-y border-dotted border-[var(--nc-border)]">
        {BOOT_STEPS.map((step, idx) => (
          <li
            key={step.index}
            ref={stepRefs[idx]}
            data-preloader-step={idx === 0 ? "active" : "idle"}
            className="flex items-center justify-between gap-3 py-2.5 text-xs sm:py-3 sm:text-[0.8125rem]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="font-mono text-[11px] text-[#afb8c2] tabular">
                [{step.index}]
              </span>
              <span
                data-step-dot
                className="relative flex size-4 shrink-0 items-center justify-center border"
              >
                <Check
                  data-step-check
                  className="size-2.5 text-[#121314]"
                  strokeWidth={3}
                />
              </span>
              <span className="font-mono truncate text-[12px] tracking-[0.04em] text-[#f8fcfd] uppercase">
                {step.label}
              </span>
            </div>
            <span
              data-step-tag
              className="font-mono shrink-0 text-[11px] tracking-[0.08em] text-[#afb8c2] uppercase"
            >
              {step.tag}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

