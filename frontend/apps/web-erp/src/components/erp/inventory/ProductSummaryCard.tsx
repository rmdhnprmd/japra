"use client";

import { Boxes, FileCheck2, PackagePlus } from "lucide-react";
import Link from "next/link";
import { formatIdr } from "@/lib/workspace/formatters";
import type { ProductFormValues, UomConversionRow } from "./productFormTypes";

interface ProductSummaryCardProps {
  branchName: string;
  categoryName: string | null;
  values: ProductFormValues;
  uoms: UomConversionRow[];
  submitting: boolean;
}

export function ProductSummaryCard({
  branchName,
  categoryName,
  values,
  uoms,
  submitting,
}: ProductSummaryCardProps) {
  const baseUom = values.baseUom.trim() || "Pcs";
  const parsedSellPrice = Math.max(0, Number(values.sellPrice) || 0);
  const parsedReorderLevel = Math.max(0, Number(values.reorderLevel) || 0);
  const parsedTaxPercent = Math.round((Number(values.taxRate) || 0) * 100);
  const validUomCount = uoms.filter(
    (u) => u.uom_name.trim() && Number(u.conversion_to_base) > 0,
  ).length;

  return (
    <aside className="space-y-4 lg:col-span-4 lg:sticky lg:top-6">
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex items-center gap-2 border-b border-line pb-3">
          <FileCheck2 className="size-4 text-accent" aria-hidden />
          <h2 className="text-sm font-semibold text-ink">Product Summary</h2>
        </div>

        <dl className="mt-4 space-y-2.5 text-xs">
          <div className="flex items-start justify-between gap-2">
            <dt className="text-muted">Branch</dt>
            <dd className="text-right font-medium text-ink">{branchName || "—"}</dd>
          </div>
          <div className="flex items-start justify-between gap-2">
            <dt className="text-muted">Category</dt>
            <dd className="text-right font-medium text-ink">{categoryName || "Uncategorized"}</dd>
          </div>
          <div className="flex items-start justify-between gap-2">
            <dt className="text-muted">SKU</dt>
            <dd className="text-right font-mono font-semibold text-ink">
              {values.sku.trim() ? values.sku.trim().toUpperCase() : "—"}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-2">
            <dt className="text-muted">Name</dt>
            <dd className="text-right font-medium text-ink">{values.name.trim() || "Not entered"}</dd>
          </div>
          <div className="flex items-start justify-between gap-2">
            <dt className="text-muted">Base UoM</dt>
            <dd className="text-right font-mono text-ink">{baseUom}</dd>
          </div>
          <div className="flex items-start justify-between gap-2">
            <dt className="text-muted">Sell Price</dt>
            <dd className="text-right font-mono font-semibold text-ink">
              {formatIdr(parsedSellPrice)}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-2">
            <dt className="text-muted">Tax (PPN)</dt>
            <dd className="text-right font-mono text-ink">{parsedTaxPercent}%</dd>
          </div>
          <div className="flex items-start justify-between gap-2">
            <dt className="text-muted">Min Reorder</dt>
            <dd className="text-right font-mono text-ink">
              {parsedReorderLevel} {baseUom}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-2">
            <dt className="text-muted">Alt UoMs</dt>
            <dd className="text-right font-mono text-ink">
              {validUomCount} {validUomCount === 1 ? "unit" : "units"}
            </dd>
          </div>
        </dl>

        <div className="mt-5 space-y-2.5">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
          >
            <PackagePlus className="size-3.5" aria-hidden />
            <span>{submitting ? "Saving Product..." : "Create Product"}</span>
          </button>

          <Link
            href="/inventory/products"
            className="inline-flex w-full items-center justify-center rounded-xl px-4 py-2 text-xs font-medium text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            Cancel
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-bg/60 p-4 text-[11px] text-muted">
        <div className="flex items-start gap-2">
          <Boxes className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          <p>
            <strong className="text-ink">PSAK 202 Valuation:</strong> New SKUs start with zero stock.
            Moving Average Cost calculates automatically when a Goods Received Note (GRN) or
            Stock Count is approved.
          </p>
        </div>
      </div>
    </aside>
  );
}
