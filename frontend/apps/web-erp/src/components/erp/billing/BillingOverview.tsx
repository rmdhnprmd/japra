import type { QuotaSummaryDto, WorkspaceContextDto } from "@japra/api-contract";
import { BillingEntitlementsGrid } from "@/components/erp/billing/BillingEntitlementsGrid";
import {
  QuotaProgressBar,
  getTenantStatusMeta,
} from "@/components/erp/billing/billingOverviewUtils";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

function QuotaRatioValue({ used, max }: { used: number; max: number | null }) {
  return (
    <div className="flex items-baseline gap-1 font-display">
      <span className="text-2xl font-semibold tabular-nums text-ink">{used}</span>
      <span className="text-sm font-medium tabular-nums text-muted">/ {max ?? "∞"}</span>
    </div>
  );
}

type TenantContext = NonNullable<WorkspaceContextDto["tenant"]>;

interface BillingOverviewProps {
  tenant: TenantContext;
  quotas: QuotaSummaryDto | null;
  configuredUnitCount: number;
  connection?: string | null;
}

/**
 * Subscription plan summary cards, quota entitlements, and recovery panel for Tenant Admins.
 */
export function BillingOverview({
  tenant,
  quotas,
  configuredUnitCount,
  connection,
}: BillingOverviewProps) {
  const tierLabel = formatEnumLabel(tenant.subscription_tier);
  const statusMeta = getTenantStatusMeta(tenant.status);

  const activeUnits = quotas?.active_business_units ?? configuredUnitCount;
  const maxUnits = quotas?.max_business_units ?? null;
  const remainingUnits =
    quotas?.remaining_business_units ??
    (maxUnits !== null ? Math.max(0, maxUnits - activeUnits) : null);

  const activeBranches = quotas?.active_branches ?? 0;
  const maxBranches = quotas?.max_branches ?? null;
  const remainingBranches =
    quotas?.remaining_branches ??
    (maxBranches !== null ? Math.max(0, maxBranches - activeBranches) : null);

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
            tenant.trial_days_left !== null
              ? `Trial: ${tenant.trial_days_left}d remaining`
              : `${tenant.entity_type} entity · ${formatEnumLabel(tenant.sod_profile)} SoD`
          }
        />

        <ErpStatCard
          label="Business Units"
          value={<QuotaRatioValue used={activeUnits} max={maxUnits} />}
          footer={
            remainingUnits !== null
              ? `${remainingUnits} unit slot${remainingUnits === 1 ? "" : "s"} remaining`
              : "Contract-sized unit quota"
          }
        >
          <QuotaProgressBar used={activeUnits} max={maxUnits} />
        </ErpStatCard>

        <ErpStatCard
          label="Active Branches"
          value={<QuotaRatioValue used={activeBranches} max={maxBranches} />}
          footer={
            <>
              {remainingBranches !== null ? `${remainingBranches} available` : "Unlimited"} ·{" "}
              {quotas?.max_pos_devices_per_branch !== null &&
              quotas?.max_pos_devices_per_branch !== undefined
                ? `${quotas.max_pos_devices_per_branch} POS / branch`
                : "Custom POS quota"}
            </>
          }
        >
          <QuotaProgressBar used={activeBranches} max={maxBranches} />
        </ErpStatCard>

        <ErpStatCard
          label="Workspace Health"
          badge={
            connection ? (
              <ErpStatusBadge
                tone="surface"
                title={`Analytics: ${connection}`}
                className="border-line bg-surface-2/80 px-2 font-medium"
              >
                {connection}
              </ErpStatusBadge>
            ) : null
          }
          value={
            <p className="font-display text-2xl font-semibold text-ink">
              {statusMeta.healthLabel}
            </p>
          }
          footer={`${tenant.entity_type} · SoD: ${formatEnumLabel(tenant.sod_profile)} · ${configuredUnitCount} unit${configuredUnitCount === 1 ? "" : "s"} · ${tenant.default_timezone}`}
        />
      </div>

      <BillingEntitlementsGrid tierLabel={tierLabel} quotas={quotas} />
    </div>
  );
}
