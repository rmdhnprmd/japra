"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { ChevronDown, GitBranch } from "lucide-react";
import Link from "next/link";
import type { SelectedScope } from "@/components/erp/WorkspaceContextProvider";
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
  const canSwitchScope = context.user.is_tenant_admin || context.deputy !== null;

  return (
    <div className="border-b border-line px-3 py-2.5">
      <label htmlFor="erp-context-switcher" className="sr-only">
        {context.user.is_tenant_admin ? "Workspace Scope" : "Assigned Branch"}
      </label>
      {canSwitchScope ? (
        <div className="relative flex items-center">
          <GitBranch className="pointer-events-none absolute left-2.5 size-3.5 text-muted" aria-hidden />
          <select
            id="erp-context-switcher"
            value={selectedScope}
            onChange={(e) => onSelectScope(e.target.value)}
            className="w-full appearance-none truncate rounded-lg border border-line bg-surface-2/70 py-1.5 pr-7 pl-8 text-xs font-medium text-ink transition hover:border-line-strong focus:border-accent focus:outline-none"
          >
            <option value="ALL">
              All business units ({context.organization.business_units.length})
            </option>
            {context.organization.business_units.map((unit) => (
              <optgroup key={unit.id} label={`${unit.name} (${unit.unit_type})`}>
                {unit.branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    Viewing: {unit.name} &gt; {branch.name} ({branch.code})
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
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs">
          <GitBranch className="size-3.5 shrink-0 text-muted" aria-hidden />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">
              {context.user.branch?.name ?? "Unassigned Branch"}
            </p>
            <p className="truncate font-mono text-[10px] text-muted">
              {context.user.branch?.code ?? "—"} ·{" "}
              {context.user.branch?.timezone ?? context.tenant?.default_timezone}
            </p>
          </div>
        </div>
      )}

      {statusCard ? (
        <div
          className={`mt-2 rounded-lg border p-2.5 text-[11px] leading-snug ${STATUS_TONE_CLASSES[statusCard.tone]}`}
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
