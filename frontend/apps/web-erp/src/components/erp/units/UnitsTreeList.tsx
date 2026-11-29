"use client";

import type { BranchSummaryDto, BusinessUnitSummaryDto } from "@japra/api-contract";
import { Archive, Pencil, RotateCcw } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { UnitBranchRow } from "./UnitBranchRow";

interface UnitsTreeListProps {
  units: BusinessUnitSummaryDto[];
  loading: boolean;
  isPending: boolean;
  onEditUnit: (unit: BusinessUnitSummaryDto) => void;
  onEditBranch: (branch: BranchSummaryDto) => void;
  onToggleUnitStatus: (unitId: string, nextStatus: "ACTIVE" | "ARCHIVED") => void;
  onToggleBranchStatus: (branchId: string, nextStatus: "ACTIVE" | "ARCHIVED") => void;
}

export function UnitsTreeList({
  units,
  loading,
  isPending,
  onEditUnit,
  onEditBranch,
  onToggleUnitStatus,
  onToggleBranchStatus,
}: UnitsTreeListProps) {
  if (loading) {
    return <ErpStatusBox message="Loading business units and branches..." />;
  }

  return (
    <div className="space-y-4">
      {units.map((unit) => (
        <section key={unit.id} className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {unit.logo_data_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={unit.logo_data_url}
                  alt={`${unit.brand_name || unit.name} logo`}
                  className="max-h-8 max-w-24 rounded border border-line bg-bg px-1.5 py-0.5 object-contain"
                />
              ) : null}
              <h3 className="font-display text-base font-semibold text-ink">{unit.name}</h3>
              {unit.brand_name ? (
                <ErpStatusBadge
                  tone="neutral"
                  mono={false}
                  className="border-accent/30 bg-accent/10 px-2 text-[10.5px] font-medium text-accent"
                >
                  Brand: {unit.brand_name}
                </ErpStatusBadge>
              ) : null}
              <ErpStatusBadge
                tone="neutral"
                mono={false}
                className="px-2 text-[10.5px] font-medium text-muted"
              >
                {formatEnumLabel(unit.unit_type)}
              </ErpStatusBadge>
              <ErpStatusBadge
                tone={unit.status === "ACTIVE" ? "mint" : "neutral"}
                mono={false}
                className={`px-2 text-[10.5px] ${unit.status !== "ACTIVE" ? "text-muted" : ""}`}
              >
                {formatEnumLabel(unit.status)}
              </ErpStatusBadge>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ErpButton
                variant="secondary"
                size="sm"
                disabled={isPending}
                onClick={() => onEditUnit(unit)}
                className="bg-transparent"
              >
                <Pencil className="size-3.5 text-muted" aria-hidden />
                <span>Edit Unit / Brand</span>
              </ErpButton>
              <ErpButton
                variant="secondary"
                size="sm"
                disabled={isPending}
                onClick={() =>
                  onToggleUnitStatus(unit.id, unit.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE")
                }
                className="bg-transparent text-muted hover:text-ink"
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
              </ErpButton>
            </div>
          </div>

          <div className="mt-4 divide-y divide-line">
            {unit.branches.length === 0 ? (
              <p className="py-2 text-xs text-muted">No branches in this business unit yet.</p>
            ) : (
              unit.branches.map((branch) => (
                <UnitBranchRow
                  key={branch.id}
                  branch={branch}
                  isPending={isPending}
                  onEditBranch={onEditBranch}
                  onToggleBranchStatus={onToggleBranchStatus}
                />
              ))
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
