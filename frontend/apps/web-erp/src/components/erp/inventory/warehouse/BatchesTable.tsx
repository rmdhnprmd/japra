"use client";

import type { InventoryBatchRecord, WarehouseBinRecord } from "@japra/api-contract";
import { ExternalLink, Layers, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel, formatGroupedNumber } from "@/lib/workspace/formatters";
import { WarehouseEmptyState } from "./WarehouseEmptyState";
import { type BatchSortKey, resolveBatchStatusTone } from "./warehouseUtils";

interface BatchesTableProps {
  batches: InventoryBatchRecord[];
  bins: WarehouseBinRecord[];
  isFiltered: boolean;
  canMutate: boolean;
  submitting: boolean;
  sortKey: BatchSortKey | null;
  sortDir: ErpSortDir;
  onToggleSort: (column: BatchSortKey) => void;
  onTransferBin: (batch: InventoryBatchRecord, toBinId: string) => Promise<void>;
  onToggleStatus: (batch: InventoryBatchRecord) => Promise<void>;
}

/**
 * Lot & batch list built on ErpTableShell with sortable columns, inline bin assignment,
 * row action menu, and responsive mobile cards.
 */
export function BatchesTable({
  batches,
  bins,
  isFiltered,
  canMutate,
  submitting,
  sortKey,
  sortDir,
  onToggleSort,
  onTransferBin,
  onToggleStatus,
}: BatchesTableProps) {
  const router = useRouter();

  if (batches.length === 0) {
    if (isFiltered) {
      return <ErpStatusBox message="No inventory batches match the current filter." />;
    }

    return (
      <WarehouseEmptyState
        icon={Layers}
        title="No inventory batches yet"
        description="Receive incoming product lots with optional bin placement, expiry dates, and unit valuation."
      />
    );
  }

  const buildRowActions = (batch: InventoryBatchRecord): ErpRowActionItem[] => {
    const items: ErpRowActionItem[] = [];
    if (canMutate && batch.status !== "DEPLETED") {
      const isQuarantined = batch.status === "QUARANTINE";
      items.push({
        id: "toggle-status",
        label: isQuarantined ? "Release from Quarantine" : "Move to Quarantine",
        icon: isQuarantined ? ShieldCheck : ShieldAlert,
        tone: isQuarantined ? "accent" : "danger",
        disabled: submitting,
        onSelect: () => void onToggleStatus(batch),
      });
    }
    items.push({
      id: "view-product",
      label: "View Product",
      icon: ExternalLink,
      onSelect: () => router.push(`/inventory/products/${batch.product_id}`),
    });
    return items;
  };

  return (
    <div className="space-y-3">
      {/* Mobile cards */}
      <div className="space-y-2.5 lg:hidden">
        {batches.map((batch) => {
          const sameBranchBins = bins.filter(
            (b) => b.is_active && b.branch_id === batch.branch_id,
          );
          const rowActions = buildRowActions(batch);

          return (
            <article
              key={batch.id}
              className="rounded-2xl border border-line bg-surface p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-ink">{batch.batch_number}</p>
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
                  <p className="text-[10.5px] uppercase tracking-wider text-muted">On Hand</p>
                  <p className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                    {formatGroupedNumber(Number(batch.qty_on_hand))}
                  </p>
                </div>
                <div>
                  <p className="text-[10.5px] uppercase tracking-wider text-muted">Expiry</p>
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

      <ErpAttachedPagination className="lg:hidden" />

      {/* Desktop table */}
      <ErpTableShell
        className="hidden lg:block"
        minWidthClassName="min-w-[880px] border-collapse"
        head={
          <tr className="tracking-wider">
            <ErpSortableTableHeader
              label="Batch #"
              column="batch_number"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="Product"
              column="product"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <th className="whitespace-nowrap px-3 py-3 text-left">Branch / Bin</th>
            <ErpSortableTableHeader
              label="Expiry"
              column="expiry_date"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="On Hand"
              column="qty_on_hand"
              activeKey={sortKey}
              activeDir={sortDir}
              align="right"
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="Status"
              column="status"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <th className="w-[72px] whitespace-nowrap px-3 py-3 text-right">Actions</th>
          </tr>
        }
      >
        {batches.map((batch) => {
          const sameBranchBins = bins.filter(
            (b) => b.is_active && b.branch_id === batch.branch_id,
          );
          const rowActions = buildRowActions(batch);

          return (
            <tr key={batch.id} className="transition-colors hover:bg-surface-2/60">
              <td className="whitespace-nowrap px-3 py-3">
                <p className="font-mono text-xs font-semibold text-ink">{batch.batch_number}</p>
                <p className="mt-0.5 text-[11px] text-muted">{formatEnumLabel(batch.source_type)}</p>
              </td>

              <td className="px-3 py-3">
                <Link
                  href={`/inventory/products/${batch.product_id}`}
                  className="font-mono text-[11px] font-semibold text-accent hover:underline"
                >
                  {batch.product_sku}
                </Link>
                <Link
                  href={`/inventory/products/${batch.product_id}`}
                  className="block max-w-[220px] truncate font-medium text-ink transition-colors hover:text-accent hover:underline"
                  title={batch.product_name}
                >
                  {batch.product_name}
                </Link>
              </td>

              <td className="px-3 py-3">
                <p className="text-[11px] text-muted">{batch.branch_name}</p>
                {canMutate && batch.status !== "DEPLETED" ? (
                  <ErpSelect
                    sizeVariant="compact"
                    aria-label={`Assign bin for ${batch.batch_number}`}
                    value={batch.bin_id ?? ""}
                    disabled={submitting}
                    onChange={(e) => void onTransferBin(batch, e.target.value)}
                    className="mt-1 h-7 max-w-[168px] py-0.5 text-xs"
                  >
                    <option value="">Unassigned</option>
                    {sameBranchBins.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bin_code}
                      </option>
                    ))}
                  </ErpSelect>
                ) : (
                  <p className="mt-0.5 font-mono text-xs text-ink">
                    {batch.bin_code ?? "Unassigned"}
                  </p>
                )}
              </td>

              <td className="whitespace-nowrap px-3 py-3 font-mono text-xs tabular-nums text-ink">
                {batch.expiry_date ?? <span className="font-sans text-muted">Non-expiring</span>}
              </td>

              <td className="whitespace-nowrap px-3 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                {formatGroupedNumber(Number(batch.qty_on_hand))}
              </td>

              <td className="whitespace-nowrap px-3 py-3">
                <ErpStatusBadge
                  tone={resolveBatchStatusTone(batch.status)}
                  mono={false}
                  className="text-[10.5px]"
                >
                  {formatEnumLabel(batch.status)}
                </ErpStatusBadge>
              </td>

              <td className="whitespace-nowrap px-3 py-3 text-right">
                <ErpRowActionMenu
                  ariaLabel={`Actions for batch ${batch.batch_number}`}
                  menuLabel={`Actions for ${batch.batch_number}`}
                  title="Batch actions"
                  items={rowActions}
                />
              </td>
            </tr>
          );
        })}
      </ErpTableShell>
    </div>
  );
}
