"use client";

import { ArrowRight } from "lucide-react";
import type { PlanInterest } from "../content/types";
import { scrollToTarget } from "../motion/scroll-control";

export const PLAN_EVENT = "japra:plan-interest";

/** CTA for Enterprise / Custom: pre-fills plan_interest in the demo form, then scrolls to #cta. */
export function PlanInterestButton({
  plan,
  label,
  className,
  dataCursorMode,
  dataPricingCta,
}: {
  plan: PlanInterest;
  label: string;
  className?: string;
  dataCursorMode?: "morph" | "link" | "ignore" | "native";
  dataPricingCta?: "featured" | "standard";
}) {
  return (
    <a
      href="#cta"
      className={className}
      data-cursor-mode={dataCursorMode}
      data-pricing-cta={dataPricingCta}
      onClick={(e) => {
        e.preventDefault();
        window.dispatchEvent(
          new CustomEvent<PlanInterest>(PLAN_EVENT, { detail: plan }),
        );
        scrollToTarget("#cta");
      }}
    >
      {label}
      <ArrowRight className="btn-arrow size-4 shrink-0" aria-hidden />
    </a>
  );
}

