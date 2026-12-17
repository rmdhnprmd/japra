"use client";

import type { BranchSummaryDto } from "@japra/api-contract";
import { MapPin, Pencil, Phone } from "lucide-react";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatEnumLabel, formatTaxSchemeLabel } from "@/lib/workspace/formatters";

interface UnitBranchRowProps {
  branch: BranchSummaryDto;
  isPending: boolean;
  onEditBranch: (branch: BranchSummaryDto) => void;
  onToggleBranchStatus: (branchId: string, nextStatus: "ACTIVE" | "ARCHIVED") => void;
}

/**
 * Displays a branch row within a Business Unit tree card with status and quick actions.
 */
export function UnitBranchRow({
  branch,
  isPending,
  onEditBranch,
  onToggleBranchStatus,
}: UnitBranchRowProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold text-accent">{branch.code}</span>
          <span className="text-sm font-medium text-ink">{branch.name}</span>
          <span className="font-mono text-[10.5px] text-muted">
            {branch.timezone} · {formatTaxSchemeLabel(branch.tax_scheme)} ·{" "}
            {branch.member_count ?? 0} staff
          </span>
          <ErpStatusBadge
            tone={resolveErpStatusTone(branch.status)}
            mono={false}
            className={`px-2 text-[10.5px] font-medium ${
              branch.status !== "ACTIVE" ? "text-muted" : ""
            }`}
          >
            {formatEnumLabel(branch.status)}
          </ErpStatusBadge>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted">
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3 shrink-0" aria-hidden />
            <span>{branch.address?.trim() ? branch.address : "No address set"}</span>
          </span>
          {branch.phone_number?.trim() ? (
            <span className="inline-flex items-center gap-1 font-mono text-[11px]">
              <Phone className="size-3 shrink-0" aria-hidden />
              <span>{branch.phone_number}</span>
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {branch.active_modules.map((m) => (
            <ErpStatusBadge
              key={m}
              tone="neutral"
              mono={false}
              shape="rounded"
              className="bg-bg px-2 font-medium text-muted"
            >
              {formatEnumLabel(m)}
            </ErpStatusBadge>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <ErpButton
          variant="secondary"
          size="sm"
          disabled={isPending}
          onClick={() => onEditBranch(branch)}
          className="gap-1 bg-transparent px-2.5 text-[11px]"
        >
          <Pencil className="size-3 text-muted" aria-hidden />
          <span>Edit</span>
        </ErpButton>
        <ErpLinkButton
          href="/pos?tab=devices"
          variant="secondary"
          size="sm"
          rounded="lg"
          className="min-h-0 border-line bg-transparent px-2.5 font-mono text-[11px] text-accent"
        >
          POS Devices
        </ErpLinkButton>
        <ErpButton
          variant="secondary"
          size="sm"
          disabled={isPending}
          onClick={() =>
            onToggleBranchStatus(branch.id, branch.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE")
          }
          className="border-line bg-transparent px-2.5 text-[11px] text-muted hover:text-ink"
        >
          {branch.status === "ACTIVE" ? "Archive" : "Restore"}
        </ErpButton>
      </div>
    </div>
  );
}
