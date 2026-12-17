"use client";

import type { InventoryBatchRecord, WarehouseBinRecord } from "@japra/api-contract";
import Link from "next/link";
import { ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatGroupedNumber } from "@/lib/workspace/formatters";
import { resolveBatchStatusTone } from "./warehouseUtils";

interface BatchMobileCardsProps {
  batches: InventoryBatchRecord[];
  bins: WarehouseBinRecord[];
  canMutate: boolean;
  submitting: boolean;
  buildRowActions: (batch: InventoryBatchRecord) => ErpRowActionItem[];
  onTransferBin: (batch: InventoryBatchRecord, toBinId: string) => Promise<void>;
}

/**
 * Mobile card layout for inventory batches with inline bin selector and actions.
 */
export function BatchMobileCards({
  batches,
  bins,
  canMutate,
  submitting,
  buildRowActions,
  onTransferBin,
}: BatchMobileCardsProps) {
  return (
    <div className="space-y-2.5 lg:hidden">
      {batches.map((batch) => {
        const sameBranchBins = bins.filter(
          (b) => b.is_active && b.branch_id === batch.branch_id,
        );
        const rowActions = buildRowActions(batch);

        return (
          <article
            key={batch.id}
            className="space-y-3 rounded-2xl border border-line bg-surface p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold text-ink">
                  {batch.batch_number}
                </p>
                <Link
                  href={`/inventory/products/${batch.product_id}`}
                  className="mt-0.5 block truncate text-sm font-medium text-ink hover:text-accent hover:underline"
                >
                  {batch.product_name}
                </Link>
                <p className="font-mono text-[11px] text-muted">{batch.product_sku}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <ErpStatusBadge
                  tone={resolveBatchStatusTone(batch.status)}
                  mono={false}
                  className="text-[10.5px]"
                >
                  {formatEnumLabel(batch.status)}
                </ErpStatusBadge>
                <ErpRowActionMenu
                  ariaLabel={`Actions for batch ${batch.batch_number}`}
                  menuLabel={`Actions for ${batch.batch_number}`}
                  title="Batch actions"
                  items={rowActions}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-line pt-3 text-xs">
              <div>
                <p className="text-[10.5px] uppercase tracking-wider text-muted">
                  On Hand
                </p>
                <p className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                  {formatGroupedNumber(Number(batch.qty_on_hand))}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] uppercase tracking-wider text-muted">
                  Expiry
                </p>
                <p className="mt-0.5 font-mono tabular-nums text-ink">
                  {batch.expiry_date ?? "Non-expiring"}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-[10.5px] uppercase tracking-wider text-muted">
                  {batch.branch_name} · Bin
                </p>
                {canMutate && batch.status !== "DEPLETED" ? (
                  <ErpSelect
                    sizeVariant="compact"
                    aria-label={`Assign bin for ${batch.batch_number}`}
                    value={batch.bin_id ?? ""}
                    disabled={submitting}
                    onChange={(e) => void onTransferBin(batch, e.target.value)}
                    className="mt-1 h-8 text-xs"
                  >
                    <option value="">Unassigned</option>
                    {sameBranchBins.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bin_code} — {b.name}
                      </option>
                    ))}
                  </ErpSelect>
                ) : (
                  <p className="mt-0.5 font-mono text-xs text-ink">
                    {batch.bin_code ?? "Unassigned"}
                  </p>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
