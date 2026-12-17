"use client";

import type {
  QuotaSummaryDto,
  WorkspaceBillingCheckoutResponseDto,
  WorkspaceBillingOverviewDto,
  WorkspaceContextDto,
} from "@japra/api-contract";
import { BillingEntitlementsGrid } from "@/components/erp/billing/BillingEntitlementsGrid";
import { BillingInvoicesTable } from "@/components/erp/billing/BillingInvoicesTable";
import {
  QuotaProgressBar,
  getTenantStatusMeta,
} from "@/components/erp/billing/billingOverviewUtils";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

function QuotaRatioValue({
  used,
  max,
  suffix = "",
}: {
  used: number;
  max: number | null;
  suffix?: string;
}) {
  return (
    <div className="flex items-baseline gap-1 font-display">
      <span className="text-2xl font-semibold tabular-nums text-ink">
        {used}
        {suffix}
      </span>
      <span className="text-sm font-medium tabular-nums text-muted">
        / {max !== null ? `${max}${suffix}` : "∞"}
      </span>
    </div>
  );
}

type TenantContext = NonNullable<WorkspaceContextDto["tenant"]>;

interface BillingOverviewProps {
  tenant: TenantContext;
  quotas: QuotaSummaryDto | null;
  billingOverview: WorkspaceBillingOverviewDto | null;
  configuredUnitCount: number;
  connection?: string | null;
  initialPlan?: string | null;
  initialCycle?: string | null;
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onCheckoutSuccess: (
    message: string,
    response: WorkspaceBillingCheckoutResponseDto,
  ) => Promise<void> | void;
}

/**
 * Self-service subscription portal: usage metering, Xendit upgrade/renewal checkout, and SaaS invoice history.
 */
export function BillingOverview({
  tenant,
  quotas,
  billingOverview,
  configuredUnitCount,
  connection,
  initialPlan,
  initialCycle,
  onBeforeAction,
  onError,
  onCheckoutSuccess,
}: BillingOverviewProps) {
  const effectiveQuotas = billingOverview?.quotas ?? quotas;
  const sub = billingOverview?.subscription;

  const tierCode = sub?.tier ?? tenant.subscription_tier;
  const statusCode = sub?.status ?? tenant.status;
  const tierLabel = formatEnumLabel(tierCode);
  const statusMeta = getTenantStatusMeta(statusCode);

  const activeUnits =
    billingOverview?.usage.business_units.used ??
    effectiveQuotas?.active_business_units ??
    configuredUnitCount;
  const maxUnits =
    billingOverview?.usage.business_units.limit ?? effectiveQuotas?.max_business_units ?? null;
  const remainingUnits =
    effectiveQuotas?.remaining_business_units ??
    (maxUnits !== null ? Math.max(0, maxUnits - activeUnits) : null);

  const activeBranches =
    billingOverview?.usage.branches.used ?? effectiveQuotas?.active_branches ?? 0;
  const maxBranches =
    billingOverview?.usage.branches.limit ?? effectiveQuotas?.max_branches ?? null;
  const remainingBranches =
    effectiveQuotas?.remaining_branches ??
    (maxBranches !== null ? Math.max(0, maxBranches - activeBranches) : null);

  const activeUsers = billingOverview?.usage.users.used ?? 0;
  const activePosDevices = billingOverview?.usage.pos_devices.used ?? 0;
  const posEffectiveLimit = billingOverview?.usage.pos_devices.effective_limit ?? null;
  const storageUsedMb = billingOverview?.usage.storage.used_mb ?? 0;
  const storageLimitMb = billingOverview?.usage.storage.limit_mb ?? 500;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ErpStatCard
          label="Active Plan"
          badge={
            <ErpStatusBadge
              tone={statusMeta.badgeTone}
              mono={false}
              className="px-2 text-[10.5px]"
            >
              {statusMeta.label}
            </ErpStatusBadge>
          }
          value={<p className="font-display text-2xl font-semibold text-ink">{tierLabel}</p>}
          footer={
            sub?.trial_days_left !== null && sub?.trial_days_left !== undefined
              ? `Trial: ${sub.trial_days_left}d remaining`
              : tenant.trial_days_left !== null
                ? `Trial: ${tenant.trial_days_left}d remaining`
                : sub?.current_period_end
                  ? `${formatEnumLabel(sub.billing_cycle)} · Ends ${new Date(sub.current_period_end).toLocaleDateString()}`
                  : `${tenant.entity_type} entity · ${formatEnumLabel(tenant.sod_profile)} SoD`
          }
        />

        <ErpStatCard
          label="Business Units & Branches"
          value={<QuotaRatioValue used={activeBranches} max={maxBranches} />}
          footer={
            <>
              {activeUnits}/{maxUnits ?? "∞"} units ·{" "}
              {remainingBranches !== null ? `${remainingBranches} branch left` : "Unlimited"}
              {remainingUnits !== null ? ` (${remainingUnits} unit left)` : ""}
            </>
          }
        >
          <QuotaProgressBar used={activeBranches} max={maxBranches} />
        </ErpStatCard>

        <ErpStatCard
          label="Users & POS Devices"
          value={<QuotaRatioValue used={activePosDevices} max={posEffectiveLimit} />}
          footer={`${activeUsers} active user${activeUsers === 1 ? "" : "s"} · ${
            effectiveQuotas?.max_pos_devices_per_branch !== null &&
            effectiveQuotas?.max_pos_devices_per_branch !== undefined
              ? `${effectiveQuotas.max_pos_devices_per_branch} POS / branch`
              : "Custom POS quota"
          }`}
        >
          <QuotaProgressBar used={activePosDevices} max={posEffectiveLimit} />
        </ErpStatCard>

        <ErpStatCard
          label="Workspace Storage"
          badge={
            connection ? (
              <ErpStatusBadge
                tone="surface"
                title={`Connection: ${connection}`}
                className="border-line bg-surface-2/80 px-2 font-medium"
              >
                {connection}
              </ErpStatusBadge>
            ) : null
          }
          value={<QuotaRatioValue used={storageUsedMb} max={storageLimitMb} suffix=" MB" />}
          footer={`${statusMeta.healthLabel} · ${tenant.entity_type} · ${tenant.default_timezone}`}
        >
          <QuotaProgressBar used={storageUsedMb} max={storageLimitMb} />
        </ErpStatCard>
      </div>

      <BillingEntitlementsGrid
        tierLabel={tierLabel}
        currentTier={tierCode}
        currentStatus={statusCode}
        activeBranches={Math.max(1, activeBranches)}
        quotas={effectiveQuotas}
        plans={billingOverview?.plans ?? []}
        annualDiscountPct={billingOverview?.pricing_rules.annual_discount_pct ?? 15}
        ppnRate={billingOverview?.pricing_rules.ppn_rate ?? 0.11}
        initialPlan={initialPlan}
        initialCycle={initialCycle}
        onBeforeAction={onBeforeAction}
        onError={onError}
        onCheckoutSuccess={onCheckoutSuccess}
      />

      <BillingInvoicesTable invoices={billingOverview?.invoices ?? []} />
    </div>
  );
}
