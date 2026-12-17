"use client";

import type { ReplenishmentItemDto } from "@japra/api-contract";
import { ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import { formatEnumLabel, formatGroupedNumber } from "@/lib/workspace/formatters";
import { itemRowKey, resolveReplenishmentStatusTone } from "./replenishmentUtils";

interface ReplenishmentMobileCardsProps {
  items: ReplenishmentItemDto[];
  selectedKeys: Record<string, boolean>;
  qtyOverrides: Record<string, string>;
  onToggleSelect: (item: ReplenishmentItemDto) => void;
  onChangeOrderQty: (item: ReplenishmentItemDto, value: string) => void;
}

export function ReplenishmentMobileCards({
  items,
  selectedKeys,
  qtyOverrides,
  onToggleSelect,
  onChangeOrderQty,
}: ReplenishmentMobileCardsProps) {
  return (
    <div className="space-y-3 lg:hidden">
      {items.map((item) => {
        const key = itemRowKey(item);
        const checked = Boolean(selectedKeys[key]);
        const qtyVal =
          qtyOverrides[key] ??
          String(item.suggested_order_qty > 0 ? item.suggested_order_qty : 1);

        return (
          <div
            key={key}
            className={cn(
              "space-y-3 rounded-2xl border border-line bg-surface p-3.5 shadow-xs transition-colors",
              checked && "border-accent/50 bg-accent/5",
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <label className="flex min-w-0 flex-1 items-start gap-2.5">
                <input
                  type="checkbox"
                  aria-label={`Select ${item.sku}`}
                  checked={checked}
                  onChange={() => onToggleSelect(item)}
                  className="mt-0.5 rounded border-line"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-ink">
                    {item.product_name}
                  </div>
                  <div className="font-mono text-[11px] text-muted">
                    {item.sku} · {item.branch_name ?? "Branch"}
                  </div>
                </div>
              </label>
              <ErpStatusBadge
                tone={resolveReplenishmentStatusTone(item.status)}
                mono={false}
              >
                {formatEnumLabel(item.status)}
              </ErpStatusBadge>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-xl bg-bg/50 p-2.5 text-xs">
              <div>
                <div className="text-[11px] text-muted">Available</div>
                <div className="font-mono font-medium tabular-nums text-ink">
                  {formatGroupedNumber(item.available_qty)} {item.base_uom ?? "PCS"}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted">Incoming (PO / TRF)</div>
                <div className="font-mono tabular-nums text-muted">
                  +{formatGroupedNumber(item.incoming_po_qty)} / +
                  {formatGroupedNumber(item.incoming_transfer_qty)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted">Projected / Min</div>
                <div className="font-mono tabular-nums text-ink">
                  <span className="font-semibold">
                    {formatGroupedNumber(item.projected_qty)}
                  </span>{" "}
                  <span className="text-muted">
                    / {formatGroupedNumber(item.min_reorder_level)}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted">Shortfall</div>
                <div
                  className={cn(
                    "font-mono font-semibold tabular-nums",
                    item.shortfall_qty > 0
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-muted",
                  )}
                >
                  {item.shortfall_qty > 0
                    ? formatGroupedNumber(item.shortfall_qty)
                    : "—"}
                </div>
              </div>
            </div>

            <div className="text-[11px] text-muted">
              <span>{item.preferred_supplier_name ?? "No prior PO supplier"}</span>
              {item.surplus_branches.length > 0 ? (
                <div className="text-emerald-600 dark:text-emerald-400">
                  Surplus: {item.surplus_branches[0].branch_name} (
                  {formatGroupedNumber(item.surplus_branches[0].surplus_qty)})
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-line/70 pt-2.5">
              <span className="text-xs font-medium text-muted">Order Qty</span>
              <ErpInput
                type="number"
                min="1"
                step="any"
                aria-label={`Order quantity for ${item.sku}`}
                value={qtyVal}
                onChange={(e) => onChangeOrderQty(item, e.target.value)}
                className="h-8 w-28 text-right font-mono text-xs"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
