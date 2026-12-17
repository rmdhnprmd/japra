import type {
  PublicPlanDto,
  QuotaSummaryDto,
  WorkspaceBillingCheckoutResponseDto,
} from "@japra/api-contract";
import { CheckCircle2, Lock, Sparkles } from "lucide-react";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { BillingCheckoutCard } from "./BillingCheckoutCard";

interface EntitlementTagGroupProps {
  title: string;
  items: string[] | undefined;
  emptyText: string;
}

function EntitlementTagGroup({ title, items, emptyText }: EntitlementTagGroupProps) {
  return (
    <div>
      <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">{title}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {items?.length ? (
          items.map((item) => (
            <ErpStatusBadge
              key={item}
              tone="surface"
              mono={false}
              shape="rounded"
              className="border-line bg-surface-2/60 py-1 text-xs font-medium"
            >
              {formatEnumLabel(item)}
            </ErpStatusBadge>
          ))
        ) : (
          <span className="text-xs text-muted">{emptyText}</span>
        )}
      </div>
    </div>
  );
}

interface BillingEntitlementsGridProps {
  tierLabel: string;
  currentTier: string;
  currentStatus: string;
  activeBranches: number;
  quotas: QuotaSummaryDto | null;
  plans: PublicPlanDto[];
  annualDiscountPct: number;
  ppnRate: number;
  initialPlan?: string | null;
  initialCycle?: string | null;
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onCheckoutSuccess: (
    message: string,
    response: WorkspaceBillingCheckoutResponseDto,
  ) => Promise<void> | void;
}

export function BillingEntitlementsGrid({
  tierLabel,
  currentTier,
  currentStatus,
  activeBranches,
  quotas,
  plans,
  annualDiscountPct,
  ppnRate,
  initialPlan,
  initialCycle,
  onBeforeAction,
  onError,
  onCheckoutSuccess,
}: BillingEntitlementsGridProps) {
  const capabilities = [
    {
      label: "Custom Roles",
      enabled: Boolean(quotas?.can_create_custom_roles),
      detail: quotas?.can_create_custom_roles ? "Included in plan" : "Business+ tier",
    },
    {
      label: "Inter-Unit Requisition",
      enabled: Boolean(quotas?.can_inter_unit_requisition),
      detail: quotas?.can_inter_unit_requisition ? "Cross-unit transfers" : "Business+ tier",
    },
    {
      label: "Audit Export",
      enabled: Boolean(quotas?.can_export_audit),
      detail: quotas?.can_export_audit ? "CSV & compliance logs" : "Business+ tier",
    },
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <ErpFormSectionCard
        title="Plan Entitlements & Scope"
        description={`Included organization scope, add-on modules, and governance gates for the ${tierLabel} plan.`}
        className="lg:col-span-7"
        actions={
          <ErpStatusBadge tone="surface" className="border-line bg-surface-2/70 font-medium">
            <Sparkles className="size-3 text-accent" aria-hidden />
            {tierLabel} Tier
          </ErpStatusBadge>
        }
      >
        <div className="mt-4 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <EntitlementTagGroup
              title="Allowed Unit Types"
              items={quotas?.allowed_unit_types}
              emptyText="Configured per tenant agreement"
            />
            <EntitlementTagGroup
              title="Included Add-on Modules"
              items={quotas?.allowed_addons}
              emptyText="Core ERP modules only"
            />
          </div>

          <div className="border-t border-line pt-4">
            <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">
              Governance &amp; Platform Capabilities
            </p>
            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
              {capabilities.map((cap) => (
                <div key={cap.label} className="rounded-xl border border-line bg-surface-2/40 px-3.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink">{cap.label}</span>
                    {cap.enabled ? (
                      <CheckCircle2 className="size-4 shrink-0 text-positive" aria-hidden />
                    ) : (
                      <Lock className="size-3.5 shrink-0 text-muted" aria-hidden />
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-muted">{cap.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </ErpFormSectionCard>

      <BillingCheckoutCard
        currentTier={currentTier}
        currentStatus={currentStatus}
        activeBranches={activeBranches}
        plans={plans}
        annualDiscountPct={annualDiscountPct}
        ppnRate={ppnRate}
        initialPlan={initialPlan}
        initialCycle={initialCycle}
        onBeforeAction={onBeforeAction}
        onError={onError}
        onSuccess={onCheckoutSuccess}
      />
    </div>
  );
}
