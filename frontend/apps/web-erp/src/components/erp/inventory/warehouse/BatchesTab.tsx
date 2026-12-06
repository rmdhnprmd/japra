"use client";

import type { InventoryBatchRecord, ProductDto, WarehouseBinRecord } from "@japra/api-contract";
import { ErpButton, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  ErpTableEmptyRow,
  ErpTableShell,
} from "@/components/erp/shared/ui/ErpTableShell";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import {
  transferBatchBin,
  updateBatchStatus,
} from "@/lib/workspace/client/warehouseAdvancedClient";
import { formatEnumLabel, formatGroupedNumber } from "@/lib/workspace/formatters";
import { BatchReceiveFormCard } from "./BatchReceiveFormCard";

interface BatchesTabProps {
  batches: InventoryBatchRecord[];
  bins: WarehouseBinRecord[];
  products: ProductDto[];
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function BatchesTab({
  batches,
  bins,
  products,
  branches,
  defaultBranchId,
  onRefresh,
  onError,
}: BatchesTabProps) {
  const { runAction } = useErpAsyncAction(onError);

  const handleTransfer = async (batch: InventoryBatchRecord, toBinId: string) => {
    if (!toBinId || toBinId === batch.bin_id) return;
    await runAction(() => transferBatchBin(batch.id, { to_bin_id: toBinId }), {
      errorFallback: "Bin transfer failed.",
      onSuccess: () => onRefresh(`Batch ${batch.batch_number} transferred to new bin.`),
    });
  };

  const handleStatusToggle = async (batch: InventoryBatchRecord) => {
    const nextStatus = batch.status === "QUARANTINE" ? "ACTIVE" : "QUARANTINE";
    await runAction(() => updateBatchStatus(batch.id, { status: nextStatus }), {
      errorFallback: "Status update failed.",
      onSuccess: () => onRefresh(`Batch ${batch.batch_number} marked ${nextStatus}.`),
    });
  };

  return (
    <div className="space-y-6">
      <BatchReceiveFormCard
        bins={bins}
        products={products}
        branches={branches}
        defaultBranchId={defaultBranchId}
        onRefresh={onRefresh}
        onError={onError}
      />

      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-3 text-left">Batch #</th>
            <th className="px-4 py-3 text-left">Product</th>
            <th className="px-4 py-3 text-left">Branch / Bin</th>
            <th className="px-4 py-3 text-left">Expiry</th>
            <th className="px-4 py-3 text-right">On Hand</th>
            <th className="px-4 py-3 text-left">Status</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        }
      >
        {batches.length === 0 ? (
          <ErpTableEmptyRow colSpan={7} message="No inventory batches tracked yet." />
        ) : (
          batches.map((batch) => {
            const sameBranchBins = bins.filter(
              (b) => b.is_active && b.branch_id === batch.branch_id,
            );
            return (
              <tr key={batch.id} className="hover:bg-surface-2/60">
                <td className="px-4 py-3 font-mono text-xs font-semibold text-ink">
                  {batch.batch_number}
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-ink">{batch.product_name}</div>
                  <div className="font-mono text-xs text-muted">{batch.product_sku}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="text-xs text-muted">{batch.branch_name}</div>
                  <ErpSelect
                    sizeVariant="compact"
                    aria-label={`Assign bin for ${batch.batch_number}`}
                    value={batch.bin_id ?? ""}
                    onChange={(e) => void handleTransfer(batch, e.target.value)}
                    className="mt-1 h-7 max-w-[160px] py-0.5 text-xs"
                  >
                    <option value="">Unassigned</option>
                    {sameBranchBins.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bin_code}
                      </option>
                    ))}
                  </ErpSelect>
                </td>
                <td className="px-4 py-3 font-mono text-xs tabular-nums text-ink">
                  {batch.expiry_date ?? "Non-expiring"}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                  {formatGroupedNumber(Number(batch.qty_on_hand))}
                </td>
                <td className="px-4 py-3">
                  <ErpStatusBadge
                    tone={resolveErpStatusTone(batch.status, {
                      QUARANTINE: "warning",
                      DEPLETED: "neutral",
                    })}
                  >
                    {formatEnumLabel(batch.status)}
                  </ErpStatusBadge>
                </td>
                <td className="px-4 py-3 text-right">
                  {batch.status !== "DEPLETED" ? (
                    <ErpButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleStatusToggle(batch)}
                    >
                      {batch.status === "QUARANTINE" ? "Release" : "Quarantine"}
                    </ErpButton>
                  ) : null}
                </td>
              </tr>
            );
          })
        )}
      </ErpTableShell>
    </div>
  );
}
