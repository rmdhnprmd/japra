"use client";

import { Building2, X } from "lucide-react";
import Link from "next/link";

interface SidebarTenantHeaderProps {
  tenantName: string;
  subscriptionTier: string;
  unitCount: number;
  branchCount: number;
  unitName: string | null;
  branchName: string | null;
  isTenantAdmin: boolean;
  roleLabel: string;
  roleColorVar: string;
  collapsed: boolean;
  onCloseMobile: () => void;
}

export function SidebarTenantHeader({
  tenantName,
  subscriptionTier,
  unitCount,
  branchCount,
  unitName,
  branchName,
  isTenantAdmin,
  roleLabel,
  roleColorVar,
  collapsed,
  onCloseMobile,
}: SidebarTenantHeaderProps) {
  if (collapsed) {
    return (
      <div className="flex items-center justify-center border-b border-line px-2 py-3">
        <Link
          href="/dashboard"
          title={`${tenantName} · ${roleLabel}`}
          className="relative flex size-9 items-center justify-center rounded-lg bg-[var(--cta-bg)] text-[var(--cta-ink)] transition hover:opacity-90"
        >
          <Building2 className="size-4" aria-hidden />
          <span
            className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-[var(--sidebar-bg)]"
            style={{ backgroundColor: roleColorVar }}
          />
        </Link>
      </div>
    );
  }

  const branchSubtitle = unitName && branchName
    ? `${unitName} • ${branchName}`
    : branchName ?? "Assigned Branch";

  return (
    <div className="flex items-center justify-between gap-2 px-3 py-3">
      <Link
        href="/dashboard"
        onClick={onCloseMobile}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg bg-surface-2/75 px-2.5 py-2 transition hover:bg-surface-2"
      >
        <span className="relative flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--cta-bg)] font-mono text-xs font-bold text-[var(--cta-ink)]">
          JE
          <span
            className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-surface-2"
            style={{ backgroundColor: roleColorVar }}
          />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <p className="truncate font-display text-[13px] font-semibold leading-tight text-ink">
              {tenantName}
            </p>
            {!isTenantAdmin ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-ink">
                <span
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: roleColorVar }}
                  aria-hidden
                />
                <span>{roleLabel.replace(" Staff", "").replace("Branch ", "")}</span>
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 truncate text-[10.5px] leading-tight text-muted">
            {isTenantAdmin
              ? `${subscriptionTier} · ${unitCount} Unit${unitCount === 1 ? "" : "s"} · ${branchCount} Branch${branchCount === 1 ? "" : "es"}`
              : branchSubtitle}
          </p>
        </div>
      </Link>
      <button
        type="button"
        onClick={onCloseMobile}
        aria-label="Close navigation menu"
        className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink lg:hidden"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
