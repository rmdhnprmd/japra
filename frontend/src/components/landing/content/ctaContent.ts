import type { PlanInterest } from "./types";

/** §3.9 Demo request form & CTA section content. */
export const DEMO_FORM_OPTIONS = {
  branchCount: ["1", "2–5", "6–20", ">20"],
  planInterest: [
    { value: "general", label: "General" },
    { value: "enterprise", label: "Enterprise" },
    { value: "custom", label: "Custom" },
  ] as { value: PlanInterest; label: string }[],
};

export const CTA = {
  title: "See every branch in one unified ledger.",
  body: "Tell us about your branch footprint and operational priorities. Our team will tailor a walkthrough to your workflows.",
};

