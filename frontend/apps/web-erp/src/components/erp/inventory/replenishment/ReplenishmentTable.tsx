"use client";

import type { ReplenishmentItemDto } from "@japra/api-contract";
import { PackageCheck } from "lucide-react";
import { ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatEnumLabel, formatGroupedNumber } from "@/lib/workspace/formatters";
import { ReplenishmentMobileCards } from "./ReplenishmentMobileCards";
import { itemRowKey, resolveReplenishmentStatusTone } from "./replenishmentUtils";

interface ReplenishmentTableProps {
  items: ReplenishmentItemDto[];
  isFiltered: boolean;
  selectedKeys: Record<string, boolean>;
  qtyOverrides: Record<string, string>;
  onToggleSelect: (item: ReplenishmentItemDto) => void;
  onChangeOrderQty: (item: ReplenishmentItemDto, value: string) => void;
}

export function ReplenishmentTable({
  items,
  isFiltered,
  selectedKeys,
  qtyOverrides,
  onToggleSelect,
  onChangeOrderQty,
}: ReplenishmentTableProps) {
  if (items.length === 0) {
    if (isFiltered) {
      return <ErpStatusBox message="No replenishment items match the current filter." />;
    }
    return (
      <div className="rounded-2xl border border-dashed border-line-strong/70 bg-bg/35 px-6 py-12 text-center">
        <span className="mx-auto inline-flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-accent">
          <PackageCheck className="size-4" aria-hidden />
        </span>
        <h2 className="mt-3 text-sm font-semibold tracking-tight text-ink">
          All stocked items are healthy
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
          Set a minimum reorder level on products to monitor shortfalls and generate Draft PRs or Branch Transfers here.
        </p>
      </div>
    );
  }

  return (
    <>
      <ReplenishmentMobileCards
        items={items}
        selectedKeys={selectedKeys}
        qtyOverrides={qtyOverrides}
        onToggleSelect={onToggleSelect}
        onChangeOrderQty={onChangeOrderQty}
      />
      <ErpTableShell
        className="hidden lg:block"
        minWidthClassName="min-w-[920px]"
        head={
          <tr>
            <th className="w-10 px-3 py-3 text-center">Sel</th>
            <th className="px-3 py-3">Product & Branch</th>
            <th className="px-3 py-3 text-right">Available</th>
            <th className="px-3 py-3 text-right">Incoming (PO / TRF)</th>
            <th className="px-3 py-3 text-right">Projected</th>
            <th className="px-3 py-3 text-right">Min Reorder</th>
            <th className="px-3 py-3 text-right">Shortfall</th>
            <th className="w-28 px-3 py-3 text-right">Order Qty</th>
            <th className="px-3 py-3">Sourcing Hint</th>
            <th className="px-3 py-3">Status</th>
          </tr>
        }
      >
        {items.map((item) => {
          const key = itemRowKey(item);
          const checked = Boolean(selectedKeys[key]);
          const qtyVal =
            qtyOverrides[key] ??
            String(item.suggested_order_qty > 0 ? item.suggested_order_qty : 1);

          return (
            <tr
              key={key}
              className={cn(
                "transition-colors hover:bg-bg/40",
                checked && "bg-accent/5",
              )}
            >
              <td className="px-3 py-3 text-center">
                <input
                  type="checkbox"
                  aria-label={`Select ${item.sku}`}
                  checked={checked}
                  onChange={() => onToggleSelect(item)}
                  className="rounded border-line"
                />
              </td>
              <td className="px-3 py-3">
                <div className="font-medium text-ink">{item.product_name}</div>
                <div className="font-mono text-[11px] text-muted">
                  {item.sku} · {item.branch_name ?? "Branch"}
                </div>
              </td>
              <td className="px-3 py-3 text-right font-mono tabular-nums text-ink">
                {formatGroupedNumber(item.available_qty)} {item.base_uom ?? "PCS"}
              </td>
              <td className="px-3 py-3 text-right font-mono tabular-nums text-muted">
                +{formatGroupedNumber(item.incoming_po_qty)} / +
                {formatGroupedNumber(item.incoming_transfer_qty)}
              </td>
              <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                {formatGroupedNumber(item.projected_qty)}
              </td>
              <td className="px-3 py-3 text-right font-mono tabular-nums text-muted">
                {formatGroupedNumber(item.min_reorder_level)}
              </td>
              <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                {item.shortfall_qty > 0 ? formatGroupedNumber(item.shortfall_qty) : "—"}
              </td>
              <td className="px-3 py-2 text-right">
                <ErpInput
                  type="number"
                  min="1"
                  step="any"
                  aria-label={`Order quantity for ${item.sku}`}
                  value={qtyVal}
                  onChange={(e) => onChangeOrderQty(item, e.target.value)}
                  className="h-8 text-right font-mono text-xs"
                />
              </td>
              <td className="px-3 py-3 text-[11px] text-muted">
                <div>{item.preferred_supplier_name ?? "No prior PO supplier"}</div>
                {item.surplus_branches.length > 0 ? (
                  <div className="text-emerald-600 dark:text-emerald-400">
                    Surplus: {item.surplus_branches[0].branch_name} (
                    {formatGroupedNumber(item.surplus_branches[0].surplus_qty)})
                  </div>
                ) : null}
              </td>
              <td className="px-3 py-3">
                <ErpStatusBadge
                  tone={resolveReplenishmentStatusTone(item.status)}
                  mono={false}
                >
                  {formatEnumLabel(item.status)}
                </ErpStatusBadge>
              </td>
            </tr>
          );
        })}
      </ErpTableShell>
    </>
  );
}
