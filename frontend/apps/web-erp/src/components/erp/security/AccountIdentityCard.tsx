"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { IdCard } from "lucide-react";
import { getTenantStatusMeta } from "@/components/erp/billing/billingOverviewUtils";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCopyButton } from "@/components/erp/shared/ui/ErpCopyButton";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { useClipboardCopy } from "@/components/shared/useClipboardCopy";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { ROLE_ACCENT_RULES } from "@/lib/workspace/nav/config";

interface AccountIdentityCardProps {
  user: WorkspaceContextDto["user"];
  tenant: WorkspaceContextDto["tenant"];
}

function formatRoleLabel(roleCode: string): string {
  const upper = roleCode.toUpperCase();
  const matched = ROLE_ACCENT_RULES.find((rule) => rule.role === upper);
  return matched ? matched.label : formatEnumLabel(roleCode);
}

/**
 * Read-only summary of the signed-in account's personal credentials, tenant affiliation,
 * workspace login slug, active plan, role ownership level, and assigned branch scope.
 */
export function AccountIdentityCard({ user, tenant }: AccountIdentityCardProps) {
  const { copiedTarget, copyError, copyText } = useClipboardCopy<"slug">({
    resetDelayMs: 1800,
  });

  const isPrimaryOwner = user.roles.some((r) => r.toUpperCase() === "TENANT_ADMIN");
  const formattedRoles = user.roles.map(formatRoleLabel).join(", ") || "-";
  const hasDistinctLegalName =
    Boolean(tenant?.legal_name) && tenant?.legal_name.trim() !== tenant?.display_name.trim();
  const planLabel = tenant ? formatEnumLabel(tenant.subscription_tier) : null;
  const planStatusMeta = tenant ? getTenantStatusMeta(tenant.status) : null;
  const planStatusBadge =
    tenant && planStatusMeta
      ? tenant.status.toUpperCase() === "TRIAL" && tenant.trial_days_left !== null
        ? `${tenant.trial_days_left}d left`
        : planStatusMeta.label
      : null;
  const showPlanStatusBadge = Boolean(
    planStatusBadge && planLabel && planStatusBadge.toLowerCase() !== planLabel.toLowerCase(),
  );

  return (
    <ErpFormSectionCard
      icon={IdCard}
      title="Account Identity"
      headerBorder={false}
      className="space-y-3 lg:col-span-2"
    >
      <p className="text-xs text-muted">
        Review your login identity, contact details, workspace slug for staff sign-in, active
        plan, roles, and branch assignment.
      </p>
      <dl className="grid gap-2.5 text-xs md:grid-cols-2 md:gap-x-8">
        <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
          <dt className="shrink-0 text-muted">Current Name</dt>
          <dd className="min-w-0 truncate text-right font-semibold text-ink">{user.full_name}</dd>
        </div>

        <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
          <dt className="shrink-0 text-muted">Login Credential</dt>
          <dd className="min-w-0 truncate text-right font-mono text-ink">
            {user.email ?? user.staff_id ?? user.username ?? "-"}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
          <dt className="shrink-0 text-muted">Phone / WA</dt>
          <dd className="min-w-0 truncate text-right font-mono text-ink">
            {user.phone_number?.trim() || "-"}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
          <dt className="shrink-0 text-muted">Workspace</dt>
          <dd className="min-w-0 text-right">
            {tenant ? (
              <>
                <span className="inline-flex max-w-full items-center justify-end gap-1.5">
                  <span className="min-w-0 truncate font-semibold text-ink">
                    {tenant.display_name}
                  </span>
                  <ErpStatusBadge
                    tone="neutral"
                    shape="rounded"
                    className="px-1.5 py-0 text-[10px] font-medium"
                  >
                    {tenant.entity_type}
                  </ErpStatusBadge>
                </span>
                {hasDistinctLegalName ? (
                  <span className="block truncate text-[11px] text-muted">
                    {tenant.legal_name}
                  </span>
                ) : null}
              </>
            ) : (
              <span className="text-ink">-</span>
            )}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
          <dt className="shrink-0 text-muted">Workspace Slug</dt>
          {tenant?.slug ? (
            <dd className="flex min-w-0 items-center justify-end gap-1.5 font-mono text-ink">
              <span className="truncate" title={tenant.slug}>
                {tenant.slug}
              </span>
              <ErpCopyButton
                copied={copiedTarget === "slug"}
                onCopy={() => void copyText(tenant.slug, "slug")}
                ariaLabel="Copy workspace slug"
                title="Copy workspace slug (used for Staff ID sign-in)"
                className="focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              />
            </dd>
          ) : (
            <dd className="font-mono text-ink">-</dd>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2">
          <dt className="shrink-0 text-muted">Roles</dt>
          <dd
            className="flex min-w-0 items-center justify-end gap-1.5"
            title={user.roles.join(", ") || undefined}
          >
            <span className="truncate font-medium text-ink">{formattedRoles}</span>
            {isPrimaryOwner ? (
              <ErpStatusBadge
                tone="mint"
                shape="rounded"
                mono={false}
                className="px-1.5 py-0 text-[10px] font-medium"
              >
                Primary Owner
              </ErpStatusBadge>
            ) : null}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-2 md:border-b-0 md:pb-0">
          <dt className="shrink-0 text-muted">Branch</dt>
          <dd className="min-w-0 truncate text-right text-ink">
            {user.branch
              ? `${user.branch.name} (${user.branch.code})`
              : "All Branches (Tenant-Wide)"}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-4">
          <dt className="shrink-0 text-muted">Subscription Plan</dt>
          <dd className="flex min-w-0 items-center justify-end gap-1.5">
            {tenant && planLabel ? (
              <>
                <span className="truncate font-semibold text-ink">{planLabel}</span>
                {showPlanStatusBadge && planStatusMeta ? (
                  <ErpStatusBadge
                    tone={planStatusMeta.badgeTone}
                    shape="rounded"
                    mono={false}
                    className="px-1.5 py-0 text-[10px] font-medium"
                  >
                    {planStatusBadge}
                  </ErpStatusBadge>
                ) : null}
              </>
            ) : (
              <span className="text-ink">-</span>
            )}
          </dd>
        </div>
      </dl>

      {copyError ? (
        <p role="status" className="text-[11px] text-warning">
          {copyError}
        </p>
      ) : null}
    </ErpFormSectionCard>
  );
}
