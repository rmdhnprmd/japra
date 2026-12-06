"use client";

import type { OnboardingStateDto } from "@japra/api-contract";
import { Building2, KeyRound, Layers, MapPin, Shield, Users } from "lucide-react";
import type { ReactNode } from "react";
import type {
  Step1FormState,
  Step2FormState,
  Step3FormState,
  Step5FormState,
} from "../onboardingTypes";

interface ReviewCardProps {
  icon: ReactNode;
  title: string;
  badge?: string;
  badgeClassName?: string;
  children: ReactNode;
}

function ReviewCard({ icon, title, badge, badgeClassName, children }: ReviewCardProps) {
  return (
    <div className="rounded-xl border border-line bg-bg/60 p-3.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-semibold text-ink">
          {icon}
          <span>{title}</span>
        </p>
        {badge ? (
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${badgeClassName ?? ""}`}
          >
            {badge}
          </span>
        ) : null}
      </div>
      {children}
    </div>
  );
}

interface Step7SummaryGridProps {
  step1: Step1FormState;
  step2: Step2FormState;
  step3: Step3FormState;
  step5?: Step5FormState;
  totalSteps: number;
  serverTenant?: OnboardingStateDto["tenant"];
  legalName: string;
  slug: string;
  unitTitle: string;
  coreModuleCount: number;
  activeAddonCount: number;
  activeRoleCount: number;
  invitedStaffCount: number;
  managerLimitLabel: string;
  hardCapLabel: string;
}

export function Step7SummaryGrid({
  step1,
  step2,
  step3,
  step5,
  totalSteps,
  serverTenant,
  legalName,
  slug,
  unitTitle,
  coreModuleCount,
  activeAddonCount,
  activeRoleCount,
  invitedStaffCount,
  managerLimitLabel,
  hardCapLabel,
}: Step7SummaryGridProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <ReviewCard
        icon={<Shield className="size-3.5 text-accent" aria-hidden />}
        title="Entity & Governance"
        badge={`${step1.entityType} · ${step1.sodProfile}`}
        badgeClassName="bg-tint-lavender text-[var(--tint-ink-lavender)]"
      >
        <p className="mt-2 font-medium text-ink">{legalName}</p>
        <p className="mt-0.5 text-[10.5px] text-muted">
          Verify legal spelling before launch (later edits require Admin PIN).
        </p>
        <p className="mt-1 font-mono text-[11px] text-muted">
          URL: <span className="text-ink">app.japra.com/{slug}</span>
        </p>
        <p className="mt-1 font-mono text-[11px] text-muted">
          Admin PIN: <span className="text-positive">Active</span> · Auditor:{" "}
          {step1.auditorEmail || serverTenant?.auditor_email || "None (Trial)"}
        </p>
      </ReviewCard>

      <ReviewCard
        icon={<Building2 className="size-3.5 text-accent" aria-hidden />}
        title="Unit & First Branch"
        badge={step2.unitType}
        badgeClassName="bg-tint-mint text-[var(--tint-ink-mint)]"
      >
        <p className="mt-2 font-medium text-ink">
          {step2.unitName} · {unitTitle}
        </p>
        <p className="mt-1 flex items-center gap-1 text-muted">
          <MapPin className="size-3 shrink-0 text-accent" aria-hidden />
          <span className="truncate">
            {step3.branchName} ({step3.branchCode}) · {step3.branchTimezone}
          </span>
        </p>
        <p className="mt-1 font-mono text-[11px] text-muted">
          Sample data:{" "}
          <span className="text-ink">
            {step3.loadSampleData || serverTenant?.has_sample_data
              ? "Loaded (1-click purge)"
              : "Empty workspace"}
          </span>
        </p>
      </ReviewCard>

      <ReviewCard
        icon={<Layers className="size-3.5 text-accent" aria-hidden />}
        title="Modules & Roles"
      >
        <p className="mt-2 text-muted">
          <strong className="text-ink">{coreModuleCount} Core</strong> +{" "}
          <strong className="text-ink">{activeAddonCount} Add-ons</strong> active
        </p>
        <p className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-muted">
          <Users className="size-3 text-positive" aria-hidden />
          <span>
            {activeRoleCount} roles ready ·{" "}
            {invitedStaffCount > 0 ? `${invitedStaffCount} invited` : "Sandbox Role Preview on"}
          </span>
        </p>
      </ReviewCard>

      <ReviewCard
        icon={<KeyRound className="size-3.5 text-accent" aria-hidden />}
        title="Approval Limits & SLAs"
      >
        <p className="mt-2 font-mono text-[11.5px] text-ink">
          Limit:{" "}
          <strong>{totalSteps === 6 ? "IDR 10,000,000" : managerLimitLabel}</strong> → Cap:{" "}
          <strong className="text-accent">
            {totalSteps === 6 ? "IDR 50,000,000" : hardCapLabel}
          </strong>
        </p>
        <p className="mt-1 font-mono text-[11px] text-muted">
          SLA: {step5?.branchSla ?? 1}d Branch · {step5?.taSla ?? 1}d Admin
        </p>
      </ReviewCard>
    </div>
  );
}
