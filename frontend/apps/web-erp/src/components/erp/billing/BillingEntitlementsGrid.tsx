import type { QuotaSummaryDto } from "@japra/api-contract";
import { Building2, CheckCircle2, Lock, ReceiptText, ShieldCheck, Sparkles } from "lucide-react";
import { ErpFormSectionCard, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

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
  quotas: QuotaSummaryDto | null;
}

export function BillingEntitlementsGrid({ tierLabel, quotas }: BillingEntitlementsGridProps) {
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

      <ErpFormSectionCard
        icon={ReceiptText}
        title="Xendit Checkout & Proration"
        description="Automated SaaS invoicing & recovery"
        className="flex flex-col justify-between lg:col-span-5"
        actions={
          <ErpStatusBadge tone="surface" className="shrink-0 border-line font-medium text-muted">
            Coming Soon
          </ErpStatusBadge>
        }
      >
        <div className="flex flex-1 flex-col justify-between">
          <div>
            <p className="mt-4 text-xs leading-relaxed text-muted">
              Automated SaaS invoice payments, plan upgrades, proration with 11% VAT (PPN), and e-Faktur downloads via
              Xendit are coming soon. This page also serves as your account recovery route.
            </p>

            <dl className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface-2/40 text-xs">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted">Payment Rail</dt>
                <dd className="font-medium text-ink">Xendit Settlement</dd>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted">Tax &amp; Documents</dt>
                <dd className="font-medium text-ink">11% VAT (PPN) · e-Faktur</dd>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted">Suspension Recovery</dt>
                <dd className="font-medium text-ink">Zero data loss restore</dd>
              </div>
            </dl>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <ErpLinkButton
              href="/workspace/units"
              variant="secondary"
              size="sm"
              rounded="lg"
              className="bg-surface px-3.5"
            >
              <Building2 className="size-3.5 text-muted" aria-hidden />
              Manage Units &amp; Branches
            </ErpLinkButton>
            <ErpLinkButton
              href="/profile/security"
              variant="secondary"
              size="sm"
              rounded="lg"
              className="bg-surface px-3.5"
            >
              <ShieldCheck className="size-3.5 text-muted" aria-hidden />
              Account Security
            </ErpLinkButton>
          </div>
        </div>
      </ErpFormSectionCard>
    </div>
  );
}
