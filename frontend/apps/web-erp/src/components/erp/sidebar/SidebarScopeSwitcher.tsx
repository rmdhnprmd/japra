"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { ChevronDown, GitBranch } from "lucide-react";
import type { SelectedScope } from "@/components/erp/WorkspaceContextProvider";
import {
  ErpFormField,
  ErpLinkButton,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout, type ErpCalloutTone } from "@/components/erp/shared/ui/ErpCallout";
import { cn } from "@/lib/utils";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import type { SidebarStatusCard } from "@/lib/workspace/nav/types";

interface SidebarScopeSwitcherProps {
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  statusCard: SidebarStatusCard | null;
  onSelectScope: (scope: SelectedScope) => void;
  onCloseMobile: () => void;
}

const STATUS_CALLOUT_TONE: Record<SidebarStatusCard["tone"], ErpCalloutTone> = {
  hard_suspended: "danger",
  suspended: "warning",
  deputy: "lavender",
  grace: "warning",
  trial: "warning",
};

const STATUS_EXTRA_CLASS: Partial<Record<SidebarStatusCard["tone"], string>> = {
  grace: "border-warning/35 bg-tint-peach/80",
  trial: "border-warning/35 bg-tint-peach/70",
};

export function SidebarScopeSwitcher({
  context,
  selectedScope,
  statusCard,
  onSelectScope,
  onCloseMobile,
}: SidebarScopeSwitcherProps) {
  const isTa = context.user.is_tenant_admin;
  const isTrial = (context.tenant?.status ?? "").toUpperCase() === "TRIAL";
  const isDeputy = !isTa && context.deputy !== null;
  const isActingAsBm =
    isTa &&
    context.user.acting_as_bm_branch_id !== null &&
    selectedScope === context.user.acting_as_bm_branch_id;

  // PRD 16 §3.2 & new_japra.pen (bhwSo): Context Selector hidden for Tenant Admin during Trial
  // and omitted for single-branch staff (branch unit & name shown in header instead).
  const showContextSelector = (isTa && !isTrial) || isDeputy;

  if (!showContextSelector && !statusCard) {
    return null;
  }

  return (
    <div className="px-3 pb-4">
      {showContextSelector ? (
        <ErpFormField
          htmlFor="erp-context-switcher"
          label={isDeputy ? "Cross-Branch Context (Read-Only)" : "Workspace Scope"}
          srOnlyLabel
        >
          {isDeputy ? (
            <p className="mb-1 font-mono text-[9.5px] font-medium uppercase tracking-[0.06em] text-muted">
              Cross-Branch Context (Read-Only)
            </p>
          ) : null}
          <div className="relative flex items-center">
            <GitBranch className="pointer-events-none absolute left-3 size-3.5 text-muted" aria-hidden />
            <ErpSelect
              id="erp-context-switcher"
              noMargin
              rounded="xl"
              value={selectedScope}
              onChange={(e) => onSelectScope(e.target.value)}
              className="appearance-none truncate border-line bg-surface pr-7 pl-8 font-medium hover:border-line-strong"
            >
              <option value="ALL">
                All business units ({context.organization.business_units.length})
              </option>
              {context.organization.business_units.map((unit) => (
                <optgroup key={unit.id} label={`${unit.name} (${formatEnumLabel(unit.unit_type)})`}>
                  {unit.branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {isTa && context.user.acting_as_bm_branch_id === branch.id
                        ? `Acting as BM: ${branch.name} (${branch.code})`
                        : `Viewing: ${unit.name} > ${branch.name} (${branch.code})`}
                    </option>
                  ))}
                </optgroup>
              ))}
            </ErpSelect>
            <ChevronDown
              className="pointer-events-none absolute right-2.5 size-3.5 text-muted"
              aria-hidden
            />
          </div>
          {isActingAsBm ? (
            <ErpCallout
              tone="lavender"
              size="sm"
              role="status"
              className="mt-1.5 border-accent/30 bg-tint-lavender px-2.5 py-1 font-mono text-[10px] font-medium"
            >
              Acting as Branch Manager (Light SoD)
            </ErpCallout>
          ) : null}
        </ErpFormField>
      ) : null}

      {statusCard ? (
        <ErpCallout
          tone={STATUS_CALLOUT_TONE[statusCard.tone]}
          size="banner"
          className={cn(
            showContextSelector && "mt-2",
            "p-2.5 text-[11px] leading-snug",
            STATUS_EXTRA_CLASS[statusCard.tone],
          )}
        >
          <p className="font-semibold">{statusCard.title}</p>
          <p className="mt-0.5 opacity-90">{statusCard.subtitle}</p>
          {statusCard.ctaLabel && statusCard.ctaHref ? (
            <ErpLinkButton
              href={statusCard.ctaHref}
              variant="ghost"
              size="xs"
              onClick={onCloseMobile}
              className="mt-2 rounded-md bg-[var(--banner-chip-bg)] px-2 py-1 text-[10.5px] font-semibold text-ink hover:bg-[var(--banner-chip-hover)] hover:text-ink"
            >
              {statusCard.ctaLabel}
            </ErpLinkButton>
          ) : null}
        </ErpCallout>
      ) : null}
    </div>
  );
}
