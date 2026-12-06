"use client";

import type { WarehouseBinRecord } from "@japra/api-contract";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  ErpTableEmptyRow,
  ErpTableShell,
} from "@/components/erp/shared/ui/ErpTableShell";
import { updateWarehouseBin } from "@/lib/workspace/client/warehouseAdvancedClient";
import { formatGroupedNumber } from "@/lib/workspace/formatters";
import { BinCreateFormCard } from "./BinCreateFormCard";

interface BinsTabProps {
  bins: WarehouseBinRecord[];
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function BinsTab({ bins, branches, defaultBranchId, onRefresh, onError }: BinsTabProps) {
  const { runAction } = useErpAsyncAction(onError);

  const handleToggle = async (bin: WarehouseBinRecord) => {
    await runAction(() => updateWarehouseBin(bin.id, { is_active: !bin.is_active }), {
      errorFallback: "Failed to update bin.",
      onSuccess: () =>
        onRefresh(`Bin ${bin.bin_code} ${bin.is_active ? "deactivated" : "activated"}.`),
    });
  };

  return (
    <div className="space-y-6">
      <BinCreateFormCard
        branches={branches}
        defaultBranchId={defaultBranchId}
        onRefresh={onRefresh}
        onError={onError}
      />

      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-3 text-left">Bin Code</th>
            <th className="px-4 py-3 text-left">Name &amp; Branch</th>
            <th className="px-4 py-3 text-left">Zone / Coordinates</th>
            <th className="px-4 py-3 text-right">Active Batches</th>
            <th className="px-4 py-3 text-right">Units Stored</th>
            <th className="px-4 py-3 text-left">Status</th>
            <th className="px-4 py-3 text-right">Action</th>
          </tr>
        }
      >
        {bins.length === 0 ? (
          <ErpTableEmptyRow colSpan={7} message="No warehouse bins configured yet." />
        ) : (
          bins.map((bin) => (
            <tr key={bin.id} className="hover:bg-surface-2/60">
              <td className="px-4 py-3 font-mono text-xs font-semibold text-ink">{bin.bin_code}</td>
              <td className="px-4 py-3">
                <div className="font-medium text-ink">{bin.name}</div>
                <div className="text-xs text-muted">{bin.branch_name ?? "—"}</div>
              </td>
              <td className="px-4 py-3 text-xs text-muted">
                {[bin.zone, bin.aisle, bin.rack, bin.level].filter(Boolean).join(" / ") || "—"}
              </td>
              <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">
                {formatGroupedNumber(bin.active_batch_count ?? 0)}
              </td>
              <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                {formatGroupedNumber(Number(bin.total_qty_on_hand ?? 0))}
                {bin.capacity_qty ? ` / ${formatGroupedNumber(Number(bin.capacity_qty))}` : ""}
              </td>
              <td className="px-4 py-3">
                <ErpStatusBadge tone={bin.is_active ? "mint" : "neutral"}>
                  {bin.is_active ? "Active" : "Inactive"}
                </ErpStatusBadge>
              </td>
              <td className="px-4 py-3 text-right">
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleToggle(bin)}
                >
                  {bin.is_active ? "Deactivate" : "Activate"}
                </ErpButton>
              </td>
            </tr>
          ))
        )}
      </ErpTableShell>
    </div>
  );
}
