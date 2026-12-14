"use client";

import type { ProductDto } from "@japra/api-contract";
import { Archive, ArrowLeftRight, ListChecks, Pencil, RotateCcw } from "lucide-react";
import {
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  ErpDetailStatStrip,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import {
  ErpButton,
  ErpLinkButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";
import { summarizeProductStock } from "./productStockUtils";

const qtyFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 2,
});

/**
 * Sticky right-hand dossier rail summarizing total inventory valuation (PSAK 202),
 * stock distribution stats, pricing & unit economics, and quick operational actions.
 */
export function ProductDetailSidebar({
  product,
  canMutate,
  onEdit,
  onArchive,
  onRestore,
  restoring = false,
}: {
  product: ProductDto;
  canMutate: boolean;
  onEdit: () => void;
  onArchive?: () => void;
  onRestore?: () => void;
  restoring?: boolean;
}) {
  const isArchived = Boolean(product.deleted_at);
  const summary = summarizeProductStock(product);
  const totalValuation = product.stocks.reduce(
    (sum, s) => sum + Math.max(0, s.on_hand_qty) * s.avg_unit_cost,
    0,
  );

  const hasMarginData =
    product.default_sell_price > 0 && summary.avgUnitCost > 0;
  const marginAmount = product.default_sell_price - summary.avgUnitCost;
  const marginPercent = hasMarginData
    ? (marginAmount / product.default_sell_price) * 100
    : 0;

  return (
    <ErpDetailRail
      footer={
        <div className="space-y-2">
          {isArchived ? (
            canMutate && onRestore ? (
              <ErpButton
                type="button"
                variant="primary"
                size="md"
                rounded="xl"
                fullWidth
                className="gap-1.5"
                disabled={restoring}
                onClick={onRestore}
              >
                <RotateCcw className="size-3.5" aria-hidden />
                <span>{restoring ? "Restoring..." : "Restore Product"}</span>
              </ErpButton>
            ) : null
          ) : (
            <>
              {canMutate ? (
                <ErpButton
                  type="button"
                  variant="primary"
                  size="md"
                  rounded="xl"
                  fullWidth
                  className="gap-1.5"
                  onClick={onEdit}
                >
                  <Pencil className="size-3.5" aria-hidden />
                  <span>Edit Product</span>
                </ErpButton>
              ) : null}

              {product.is_stock_tracked ? (
                <ErpLinkButton
                  href="/inventory/transfers/create"
                  variant="secondary"
                  size="md"
                  rounded="xl"
                  fullWidth
                  className="gap-1.5 bg-surface"
                >
                  <ArrowLeftRight className="size-3.5" aria-hidden />
                  <span>Transfer Stock</span>
                </ErpLinkButton>
              ) : null}
            </>
          )}

          <ErpLinkButton
            href="/inventory/movements"
            variant="ghost"
            size="sm"
            rounded="xl"
            fullWidth
            className="gap-1.5"
          >
            <ListChecks className="size-3.5" aria-hidden />
            <span>Movement Ledger</span>
          </ErpLinkButton>

          {!isArchived && canMutate && onArchive ? (
            <ErpButton
              type="button"
              variant="ghost"
              size="sm"
              rounded="xl"
              fullWidth
              className="gap-1.5 text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
              onClick={onArchive}
            >
              <Archive className="size-3.5" aria-hidden />
              <span>Archive Product</span>
            </ErpButton>
          ) : null}
        </div>
      }
    >
      <ErpDetailRailSection>
        {product.is_stock_tracked ? (
          <>
            <p className="text-[11.5px] font-medium text-muted">
              Inventory Valuation (PSAK 202)
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-ink">
              {formatIdr(totalValuation)}
            </p>
            <p className="mt-1 text-xs text-muted">
              Across {summary.branchCount} branch
              {summary.branchCount === 1 ? "" : "es"}
            </p>

            <ErpDetailStatStrip
              className="mt-5"
              items={[
                {
                  label: "On-Hand",
                  value: qtyFormatter.format(summary.onHandQty),
                },
                {
                  label: "Available",
                  value: qtyFormatter.format(summary.availableQty),
                },
                {
                  label: "In-Transit",
                  value: qtyFormatter.format(summary.inTransitQty),
                },
              ]}
            />
          </>
        ) : (
          <>
            <p className="text-[11.5px] font-medium text-muted">
              Default Sell Price
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-ink">
              {formatIdr(product.default_sell_price)}
            </p>
            <p className="mt-1 text-xs text-muted">
              Non-stock / service item
            </p>
          </>
        )}
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Pricing & Unit Economics">
        <ErpDetailSpecList
          rows={[
            {
              label: "Default Sell Price",
              value: formatIdr(product.default_sell_price),
              mono: true,
            },
            {
              label: "Moving Avg Cost",
              value: formatIdr(summary.avgUnitCost),
              mono: true,
              tone: summary.avgUnitCost > 0 ? "default" : "muted",
            },
            {
              label: "Est. Gross Margin",
              value: hasMarginData
                ? `${marginPercent.toFixed(1)}% · ${formatIdr(marginAmount)}`
                : "—",
              mono: hasMarginData,
              tone: !hasMarginData
                ? "muted"
                : marginAmount >= 0
                  ? "positive"
                  : "danger",
            },
            {
              label: "Tax Rate",
              value: `${product.tax_rate}%`,
              mono: true,
            },
            {
              label: "UoM Variants",
              value: `${product.uoms.length} alternate`,
              mono: true,
              tone: product.uoms.length > 0 ? "default" : "muted",
            },
          ]}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
