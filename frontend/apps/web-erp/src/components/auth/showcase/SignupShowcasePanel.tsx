"use client";

import { memo } from "react";
import { ShowcasePanelShell } from "@/components/shared/ShowcasePanelShell";
import { formatPlanIntentLabel, type PlanIntent } from "@/lib/auth/signupTypes";
import { ShowcaseKeyValueRow, ShowcaseStatusCard } from "./cards/ShowcaseStatusCard";
import { ShowcaseStepListCard } from "./cards/ShowcaseStepListCard";
import {
  SIGNUP_PROVISIONING_STEPS,
  SIGNUP_QUOTE,
  SIGNUP_WORKSPACE_SPECS,
} from "./showcaseData";

interface SignupShowcasePanelProps {
  planIntent: PlanIntent;
  fullName?: string;
  motionKey?: string;
}

export const SignupShowcasePanel = memo(function SignupShowcasePanel({
  planIntent,
  fullName,
  motionKey,
}: SignupShowcasePanelProps) {
  const planBadge =
    planIntent === "trial" ? "TRIAL · 14D" : `${planIntent.toUpperCase()} · 14D TRIAL`;
  const ownerPreview = fullName?.trim()
    ? `${fullName.trim()} · Trial Workspace`
    : "PT Kopi Nusantara · Trial Workspace";

  return (
    <ShowcasePanelShell
      ariaLabel="JapraERP trial workspace highlights"
      statusText="14-day free trial · No credit card · Instant setup"
      motionKey={motionKey ?? planIntent}
      quote={SIGNUP_QUOTE}
    >
      <ShowcaseStepListCard
        eyebrow="INSTANT WORKSPACE SETUP"
        badge={planBadge}
        className="w-[84%]"
        badgeClassName="auth-kpi-badge bg-surface-2 text-accent"
        steps={SIGNUP_PROVISIONING_STEPS}
      />

      <ShowcaseStatusCard
        title={ownerPreview}
        badge="No Card Needed"
        titleClassName="truncate text-[12.5px]"
        badgeClassName="shrink-0 text-[10.5px]"
      >
        <li className="border-b border-line pb-2 font-mono text-[10.5px] text-muted">
          Selected plan:{" "}
          <span className="font-semibold text-ink">{formatPlanIntentLabel(planIntent)}</span> · 14
          days
        </li>
        {SIGNUP_WORKSPACE_SPECS.map((row, index) => (
          <ShowcaseKeyValueRow
            key={row.key}
            index={index}
            label={row.key}
            value={row.value}
            rowClassName="justify-between text-[11.5px]"
            labelClassName="font-medium"
            valueClassName="text-right"
          />
        ))}
      </ShowcaseStatusCard>
    </ShowcasePanelShell>
  );
});
