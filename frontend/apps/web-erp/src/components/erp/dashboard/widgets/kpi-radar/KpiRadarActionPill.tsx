"use client";

import Link from "next/link";
import { ErpLegendDot } from "../../../shared/ui/ErpLegendDot";
import { ErpCardActionPill } from "../ErpPills";

interface KpiRadarActionPillProps {
  label: string;
  statusText?: string;
  href: string;
  allOnTarget?: boolean;
}

/**
 * Priority action footer row matching JapraERP's native ErpActionRowCard geometry
 * and ErpCardActionPill affordance across both light and dark themes.
 */
export function KpiRadarActionPill({
  label,
  statusText,
  href,
  allOnTarget = false,
}: KpiRadarActionPillProps) {
  return (
    <Link
      href={href}
      className="group flex w-full items-center justify-between gap-3 rounded-[14px] border border-line bg-surface-2/40 px-3.5 py-2.5 transition-colors duration-150 hover:border-line-strong hover:bg-surface-2/75"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <ErpLegendDot color={allOnTarget ? "var(--erp-lime)" : "var(--erp-tangerine)"} />
        <span className="min-w-0">
          <span className="block truncate text-[12.5px] font-medium leading-snug text-ink">
            {label}
          </span>
          {statusText ? (
            <span className="block truncate font-mono text-[10.5px] tabular-nums text-muted">
              {statusText}
            </span>
          ) : null}
        </span>
      </span>

      <ErpCardActionPill label="Open" className="shrink-0 bg-surface" />
    </Link>
  );
}
