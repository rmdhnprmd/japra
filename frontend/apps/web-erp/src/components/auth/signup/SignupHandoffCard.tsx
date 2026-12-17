"use client";

import { ArrowRight } from "lucide-react";
import type { TenantSignupSuccess } from "@/lib/auth/signupTypes";
import { AuthLinkButton } from "../primitives/AuthButton";
import { AuthCard } from "../primitives/AuthCard";
import { AuthStatusCardHeader, AuthSummaryList } from "../primitives/AuthSummaryList";

export function SignupHandoffCard({ completed }: { completed: TenantSignupSuccess }) {
  const planIntent = completed.tenant.selectedPlanIntent.toLowerCase();
  const isPaidIntent = planIntent === "basic" || planIntent === "business";

  return (
    <AuthCard className="auth-card-enter space-y-4">
      <AuthStatusCardHeader
        statusLabel="Workspace ready"
        metaLabel="60s single-use link"
        title="Opening your workspace"
        description="Your 14-day trial is ready. We are signing you in and launching the setup wizard."
      />

      <AuthSummaryList
        rows={[
          {
            label: "Admin",
            value: completed.user.email,
            valueClassName: "font-mono font-medium break-all",
          },
          {
            label: "Workspace",
            value: completed.tenant.slug,
            valueClassName: "font-mono",
          },
          {
            label: "Plan",
            value: `${completed.tenant.selectedPlanIntent} · 14-day trial`,
            valueClassName: "font-mono font-medium text-accent",
          },
        ]}
      />

      <AuthLinkButton href={completed.redirectPath} variant="primary" size="lg" fullWidth>
        <span>Continue to setup</span>
        <ArrowRight className="size-4" aria-hidden />
      </AuthLinkButton>

      {isPaidIntent ? (
        <AuthLinkButton
          href={`/workspace/billing?plan=${encodeURIComponent(planIntent)}&intent=checkout`}
          variant="ghost"
          size="sm"
          fullWidth
        >
          <span>Or proceed to {completed.tenant.selectedPlanIntent} Xendit checkout</span>
        </AuthLinkButton>
      ) : null}
    </AuthCard>
  );
}
