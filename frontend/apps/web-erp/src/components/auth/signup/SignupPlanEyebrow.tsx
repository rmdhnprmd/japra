"use client";

import { Sparkles } from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatPlanIntentLabel, type PlanIntent } from "@/lib/auth/signupTypes";

/** Eyebrow badge showing trial eligibility and optional pre-selected plan intent. */
export function SignupPlanEyebrow({ planIntent }: { planIntent: PlanIntent }) {
  return (
    <div
      data-ptx-eyebrow=""
      className="mb-3 inline-flex flex-wrap items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-accent"
    >
      <Sparkles className="size-3" aria-hidden />
      <span>14-DAY FREE TRIAL · NO CREDIT CARD</span>
      {planIntent !== "trial" ? (
        <StatusBadge
          tone="lavender"
          shape="rounded"
          className="bg-accent-soft px-1.5 py-0.5 text-[9.5px] text-accent"
        >
          {formatPlanIntentLabel(planIntent).toUpperCase()}
        </StatusBadge>
      ) : null}
    </div>
  );
}
