"use client";

import type { BusinessUnitSummaryDto } from "@japra/api-contract";
import { Archive, RotateCcw } from "lucide-react";
import Link from "next/link";

interface UnitsTreeListProps {
  units: BusinessUnitSummaryDto[];
  loading: boolean;
  isPending: boolean;
  onToggleUnitStatus: (unitId: string, nextStatus: "ACTIVE" | "ARCHIVED") => void;
  onToggleBranchStatus: (branchId: string, nextStatus: "ACTIVE" | "ARCHIVED") => void;
}

export function UnitsTreeList({
  units,
  loading,
  isPending,
  onToggleUnitStatus,
  onToggleBranchStatus,
}: UnitsTreeListProps) {
  if (loading) {
    return <p className="text-xs text-muted">Loading business units and branches...</p>;
  }

  return (
    <div className="space-y-4">
      {units.map((unit) => (
        <section key={unit.id} className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-base font-semibold text-ink">{unit.name}</h3>
              <span className="rounded-full border border-line bg-bg px-2 py-0.5 font-mono text-[10px] text-muted">
                {unit.unit_type}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                  unit.status === "ACTIVE"
                    ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                    : "bg-bg text-muted"
                }`}
              >
                {unit.status}
              </span>
            </div>
            <button
              type="button"
              disabled={isPending}
              onClick={() => onToggleUnitStatus(unit.id, unit.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-muted hover:text-ink"
            >
              {unit.status === "ACTIVE" ? (
                <>
                  <Archive className="size-3.5" aria-hidden />
                  <span>Archive Unit</span>
                </>
              ) : (
                <>
                  <RotateCcw className="size-3.5" aria-hidden />
                  <span>Activate</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-4 divide-y divide-line">
            {unit.branches.length === 0 ? (
              <p className="py-2 text-xs text-muted">No branches in this business unit yet.</p>
            ) : (
              unit.branches.map((branch) => (
                <div key={branch.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-accent">{branch.code}</span>
                      <span className="text-sm font-medium text-ink">{branch.name}</span>
                      <span className="font-mono text-[10.5px] text-muted">
                        {branch.timezone} · {branch.tax_scheme} · {branch.member_count ?? 0} staff
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                          branch.status === "ACTIVE"
                            ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                            : "bg-bg text-muted"
                        }`}
                      >
                        {branch.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {branch.active_modules.map((m) => (
                        <span
                          key={m}
                          className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[10px] text-muted"
                        >
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href="/pos?tab=devices"
                      className="inline-flex items-center rounded-lg border border-line px-2.5 py-1.5 font-mono text-[11px] font-medium text-accent hover:border-accent/50"
                    >
                      POS Devices
                    </Link>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        onToggleBranchStatus(branch.id, branch.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE")
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-medium text-muted hover:border-line-strong hover:text-ink"
                    >
                      {branch.status === "ACTIVE" ? "Archive" : "Restore"}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
