"use client";

import type { CSSProperties } from "react";
import { memo } from "react";
import { Quote } from "lucide-react";
import "@/styles/auth.css";
import { HoloCard } from "@/components/ui/HoloCard";
import type { PlanIntent } from "@/lib/auth/signupTypes";
import { ShowcaseStatusCard } from "../showcase/cards/ShowcaseStatusCard";
import { DOT_GRID_STYLE } from "../showcase/showcaseData";
import { formatPlanIntentLabel } from "./passwordPolicy";

const PROVISIONING_STEPS = [
  { code: "01", title: "Create account & accept UU PDP", status: "Ready" },
  { code: "02", title: "Verify unique workspace email", status: "1 Email = 1 Tenant" },
  { code: "03", title: "Launch guided setup wizard", status: "60s Handoff" },
] as const;

const WORKSPACE_SPECS = [
  { key: "Guided Setup", value: "6 steps for UMKM or 7 steps for PT/CV" },
  { key: "Business Modes", value: "Retail, Services, Manufacturing, and Agency" },
  { key: "Live Sandbox", value: "SANDBOX-POS-01 with sample data" },
  { key: "Session Guard", value: "Strict no-referrer · HttpOnly cookie" },
] as const;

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
    <aside
      aria-label="JapraERP trial workspace highlights"
      className="relative hidden min-w-0 overflow-hidden rounded-[14px] border border-line bg-[var(--band)] p-9 lg:flex lg:h-full lg:flex-col lg:justify-between"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-60"
        style={DOT_GRID_STYLE}
      />

      <div className="relative z-10 inline-flex w-fit items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-[12px] font-medium text-muted shadow-xs">
        <span className="relative flex size-2 shrink-0" aria-hidden>
          <span className="ping-dot absolute inline-flex size-full animate-ping rounded-full bg-positive opacity-60 motion-reduce:hidden" />
          <span className="relative inline-flex size-2 rounded-full bg-positive" />
        </span>
        <span>14-day free trial · No credit card · Instant setup</span>
      </div>

      <div
        key={motionKey ?? planIntent}
        className="relative z-10 mx-auto my-6 w-full max-w-[540px] space-y-4"
      >
        <HoloCard className="auth-card-enter w-[84%]" surfaceClassName="shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] font-semibold tracking-wide text-muted">
              INSTANT WORKSPACE SETUP
            </span>
            <span className="auth-kpi-badge rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent">
              {planBadge}
            </span>
          </div>
          <ul className="mt-3 space-y-2">
            {PROVISIONING_STEPS.map((step, index) => (
              <li
                key={step.code}
                className="auth-stagger-item flex items-center justify-between gap-2 rounded-lg border border-line bg-bg/60 px-3 py-2 text-[12px]"
                style={{ "--i": index } as CSSProperties}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="font-mono text-[11px] font-semibold text-accent">
                    {step.code}
                  </span>
                  <span className="truncate font-medium text-ink">{step.title}</span>
                </div>
                <span className="shrink-0 font-mono text-[10.5px] font-semibold text-positive">
                  {step.status}
                </span>
              </li>
            ))}
          </ul>
        </HoloCard>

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
          {WORKSPACE_SPECS.map((row, index) => (
            <li
              key={row.key}
              className="auth-stagger-item flex items-baseline justify-between gap-3 text-[11.5px]"
              style={{ "--i": index } as CSSProperties}
            >
              <span className="shrink-0 font-mono text-[10.5px] font-medium text-muted">
                {row.key}
              </span>
              <span className="text-right text-ink">{row.value}</span>
            </li>
          ))}
        </ShowcaseStatusCard>
      </div>

      <figure className="relative z-10 space-y-3">
        <Quote className="size-5 text-accent" aria-hidden />
        <blockquote className="text-[15.5px] leading-[1.45] font-medium text-ink">
          We opened three retail branches in under 15 minutes. POS, inventory, and approval limits
          worked from day one.
        </blockquote>
        <figcaption className="flex items-center gap-3 pt-1">
          <span className="flex size-8 items-center justify-center rounded-full border border-line bg-surface-2 font-mono text-[11px] font-semibold text-ink">
            RK
          </span>
          <div className="text-left">
            <div className="text-[12.5px] font-semibold text-ink">Rina Kartika</div>
            <div className="text-[11.5px] text-muted">
              Founder · Kopi Nusantara Group (5 Branches)
            </div>
          </div>
        </figcaption>
      </figure>
    </aside>
  );
});
