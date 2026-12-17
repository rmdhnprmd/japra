"use client";

import type { WarehouseBinRecord } from "@japra/api-contract";
import { MapPin, Power, PowerOff } from "lucide-react";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatGroupedNumber } from "@/lib/workspace/formatters";
import { type BinSortKey, formatBinCoordinates } from "./warehouseUtils";

interface BinsTableProps {
  bins: WarehouseBinRecord[];
  isFiltered: boolean;
  canMutate: boolean;
  submitting: boolean;
  sortKey: BinSortKey | null;
  sortDir: ErpSortDir;
  onToggleSort: (column: BinSortKey) => void;
  onToggleActive: (bin: WarehouseBinRecord) => Promise<void>;
}

/**
 * Warehouse bins & rack locations table with capacity indicators and activation controls.
 */
export function BinsTable({
  bins,
  isFiltered,
  canMutate,
  submitting,
  sortKey,
  sortDir,
  onToggleSort,
  onToggleActive,
}: BinsTableProps) {
  if (bins.length === 0) {
    if (isFiltered) {
      return <ErpStatusBox message="No warehouse bins match the current filter." />;
    }

    return (
      <ErpEmptyState
        icon={MapPin}
        title="No warehouse bins configured"
        description="Define warehouse zones, aisles, racks, and optional unit capacity limits for structured putaway."
      />
    );
  }

  const buildRowActions = (bin: WarehouseBinRecord): ErpRowActionItem[] => {
    if (!canMutate) return [];
    return [
      {
        id: "toggle-active",
        label: bin.is_active ? "Deactivate Bin" : "Activate Bin",
        icon: bin.is_active ? PowerOff : Power,
        tone: bin.is_active ? "danger" : "accent",
        disabled: submitting,
        onSelect: () => void onToggleActive(bin),
      },
    ];
  };

  return (
    <div className="space-y-3">
      {/* Mobile cards */}
      <div className="space-y-2.5 lg:hidden">
        {bins.map((bin) => {
          const rowActions = buildRowActions(bin);
          const stored = Number(bin.total_qty_on_hand ?? 0);
          const capacity = bin.capacity_qty ? Number(bin.capacity_qty) : 0;
          const coordinates = formatBinCoordinates(bin);

          return (
            <article
              key={bin.id}
              className="rounded-2xl border border-line bg-surface p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-ink">{bin.bin_code}</p>
                  <p className="mt-0.5 truncate text-sm font-medium text-ink">{bin.name}</p>
                  <p className="text-xs text-muted">{bin.branch_name ?? "—"}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <ErpStatusBadge
                    tone={bin.is_active ? "mint" : "neutral"}
                    mono={false}
                    className="text-[10.5px]"
                  >
                    {bin.is_active ? "Active" : "Inactive"}
                  </ErpStatusBadge>
                  {rowActions.length > 0 ? (
                    <ErpRowActionMenu
                      ariaLabel={`Actions for bin ${bin.bin_code}`}
                      menuLabel={`Actions for ${bin.bin_code}`}
                      title="Bin actions"
                      items={rowActions}
                    />
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 border-t border-line pt-3 text-xs">
                <div>
                  <p className="text-[10.5px] uppercase tracking-wider text-muted">Coordinates</p>
                  <p className="mt-0.5 truncate font-mono text-ink">{coordinates}</p>
                </div>
                <div>
                  <p className="text-[10.5px] uppercase tracking-wider text-muted">Batches</p>
                  <p className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                    {formatGroupedNumber(bin.active_batch_count ?? 0)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10.5px] uppercase tracking-wider text-muted">Stored</p>
                  <p className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                    {formatGroupedNumber(stored)}
                    {capacity > 0 ? ` / ${formatGroupedNumber(capacity)}` : ""}
                  </p>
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
        minWidthClassName="min-w-[820px] border-collapse"
        head={
          <tr className="tracking-wider">
            <ErpSortableTableHeader
              label="Bin Code"
              column="bin_code"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="Location & Branch"
              column="name"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <th className="whitespace-nowrap px-3 py-3 text-left">Zone / Coordinates</th>
            <ErpSortableTableHeader
              label="Batches"
              column="active_batch_count"
              activeKey={sortKey}
              activeDir={sortDir}
              align="right"
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="Units Stored"
              column="total_qty_on_hand"
              activeKey={sortKey}
              activeDir={sortDir}
              align="right"
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="Status"
              column="is_active"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            {canMutate ? (
              <th className="w-[72px] whitespace-nowrap px-3 py-3 text-right">Actions</th>
            ) : null}
          </tr>
        }
      >
        {bins.map((bin) => {
          const rowActions = buildRowActions(bin);
          const stored = Number(bin.total_qty_on_hand ?? 0);
          const capacity = bin.capacity_qty ? Number(bin.capacity_qty) : 0;
          const overCapacity = capacity > 0 && stored >= capacity;

          return (
            <tr key={bin.id} className="transition-colors hover:bg-surface-2/60">
              <td className="whitespace-nowrap px-3 py-3 font-mono text-xs font-semibold text-ink">
                {bin.bin_code}
              </td>

              <td className="px-3 py-3">
                <p className="font-medium text-ink">{bin.name}</p>
                <p className="mt-0.5 text-[11px] text-muted">{bin.branch_name ?? "—"}</p>
              </td>

              <td className="px-3 py-3 font-mono text-xs text-muted">
                {formatBinCoordinates(bin)}
              </td>

              <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-ink">
                {formatGroupedNumber(bin.active_batch_count ?? 0)}
              </td>

              <td className="whitespace-nowrap px-3 py-3 text-right">
                <p className="font-mono text-xs tabular-nums">
                  <span className="font-semibold text-ink">{formatGroupedNumber(stored)}</span>
                  {capacity > 0 ? (
                    <span className="text-muted"> / {formatGroupedNumber(capacity)}</span>
                  ) : null}
                </p>
                {capacity > 0 ? (
                  <ErpProgressBar
                    value={stored}
                    max={capacity}
                    height="xs"
                    trackTone="line"
                    tone={overCapacity ? "warning" : "accent"}
                    className="ml-auto mt-1.5 w-20"
                  />
                ) : null}
              </td>

              <td className="whitespace-nowrap px-3 py-3">
                <ErpStatusBadge
                  tone={bin.is_active ? "mint" : "neutral"}
                  mono={false}
                  className="text-[10.5px]"
                >
                  {bin.is_active ? "Active" : "Inactive"}
                </ErpStatusBadge>
              </td>

              {canMutate ? (
                <td className="whitespace-nowrap px-3 py-3 text-right">
                  <ErpRowActionMenu
                    ariaLabel={`Actions for bin ${bin.bin_code}`}
                    menuLabel={`Actions for ${bin.bin_code}`}
                    title="Bin actions"
                    items={rowActions}
                  />
                </td>
              ) : null}
            </tr>
          );
        })}
      </ErpTableShell>
    </div>
  );
}
