"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { ChevronDown, GitBranch } from "lucide-react";
import Link from "next/link";
import type { SelectedScope } from "@/components/erp/WorkspaceContextProvider";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import type { SidebarStatusCard } from "@/lib/workspace/nav/types";

interface SidebarScopeSwitcherProps {
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  statusCard: SidebarStatusCard | null;
  onSelectScope: (scope: SelectedScope) => void;
  onCloseMobile: () => void;
}

const STATUS_TONE_CLASSES: Record<SidebarStatusCard["tone"], string> = {
  hard_suspended: "border-danger-border bg-danger-soft text-danger-ink",
  suspended: "border-warning/40 bg-tint-peach text-[var(--tint-ink-peach)]",
  deputy: "border-accent/40 bg-tint-lavender text-[var(--tint-ink-lavender)]",
  grace: "border-warning/35 bg-tint-peach/80 text-[var(--tint-ink-peach)]",
  trial: "border-warning/35 bg-tint-peach/70 text-[var(--tint-ink-peach)]",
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
        <>
          <label htmlFor="erp-context-switcher" className="sr-only">
            {isDeputy ? "Cross-Branch Context (Read-Only)" : "Workspace Scope"}
          </label>
          {isDeputy ? (
            <p className="mb-1 font-mono text-[9.5px] font-medium uppercase tracking-[0.06em] text-muted">
              Cross-Branch Context (Read-Only)
            </p>
          ) : null}
          <div className="relative flex items-center">
            <GitBranch className="pointer-events-none absolute left-3 size-3.5 text-muted" aria-hidden />
            <select
              id="erp-context-switcher"
              value={selectedScope}
              onChange={(e) => onSelectScope(e.target.value)}
              className="w-full appearance-none truncate rounded-xl border border-line bg-surface py-2 pr-7 pl-8 text-xs font-medium text-ink transition hover:border-line-strong focus:border-accent focus:outline-none"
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
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2.5 size-3.5 text-muted"
              aria-hidden
            />
          </div>
          {isActingAsBm ? (
            <p className="mt-1.5 rounded-xl border border-accent/30 bg-tint-lavender px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--tint-ink-lavender)]">
              Acting as Branch Manager (Light SoD)
            </p>
          ) : null}
        </>
      ) : null}

      {statusCard ? (
        <div
          className={`${showContextSelector ? "mt-2 " : ""}rounded-[14px] border p-2.5 text-[11px] leading-snug ${STATUS_TONE_CLASSES[statusCard.tone]}`}
        >
          <p className="font-semibold">{statusCard.title}</p>
          <p className="mt-0.5 opacity-90">{statusCard.subtitle}</p>
          {statusCard.ctaLabel && statusCard.ctaHref ? (
            <Link
              href={statusCard.ctaHref}
              onClick={onCloseMobile}
              className="mt-2 inline-flex items-center rounded-md bg-[var(--banner-chip-bg)] px-2 py-1 text-[10.5px] font-semibold text-ink transition hover:bg-[var(--banner-chip-hover)]"
            >
              {statusCard.ctaLabel}
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
