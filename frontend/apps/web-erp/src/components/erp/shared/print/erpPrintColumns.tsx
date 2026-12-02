"use client";

import type { ReactNode } from "react";
import type { PrintTableColumn } from "@/components/erp/shared/print/ErpPrintDocumentPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";

const CURRENCY_TONE_CLASSES = {
  normal: "font-mono text-zinc-800",
  muted: "font-mono text-zinc-600",
  bold: "font-mono font-bold text-zinc-950",
} as const;

/**
 * Zero-padded row index column (`01`, `02`, ...) for printable line-item tables.
 */
export function createPrintIndexColumn<TRow>(header = "No"): PrintTableColumn<TRow> {
  return {
    header,
    cellClassName: "font-mono font-bold text-zinc-500",
    render: (_row, index) => String(index + 1).padStart(2, "0"),
  };
}

/**
 * Printable item description column pairing product title with monospace SKU subtitle.
 */
export function createPrintSkuDescriptionColumn<TRow>({
  header = "SKU / Item Description",
  getTitle,
  getSku,
}: {
  header?: string;
  getTitle: (row: TRow) => ReactNode;
  getSku: (row: TRow) => string | null | undefined;
}): PrintTableColumn<TRow> {
  return {
    header,
    render: (row) => (
      <>
        <p className="font-semibold text-zinc-950">{getTitle(row)}</p>
        <p className="mt-0.5 font-mono text-[11px] text-[#5b4eb8]">
          SKU: [{getSku(row) ?? "-"}]
        </p>
      </>
    ),
  };
}

/**
 * Right-aligned monospace quantity column for printable line-item tables.
 */
export function createPrintQtyColumn<TRow>(
  renderQty: (row: TRow) => ReactNode,
  header = "Qty",
): PrintTableColumn<TRow> {
  return {
    header,
    align: "right",
    cellClassName: "font-mono font-semibold text-zinc-800",
    render: renderQty,
  };
}

/**
 * Right-aligned IDR currency column (or custom fallback such as `"-"` for zero discounts).
 */
export function createPrintCurrencyColumn<TRow>({
  header,
  getAmount,
  tone = "normal",
  zeroPlaceholder,
}: {
  header: string;
  getAmount: (row: TRow) => number;
  tone?: keyof typeof CURRENCY_TONE_CLASSES;
  zeroPlaceholder?: string;
}): PrintTableColumn<TRow> {
  return {
    header,
    align: "right",
    cellClassName: CURRENCY_TONE_CLASSES[tone],
    render: (row) => {
      const amount = getAmount(row);
      if (zeroPlaceholder !== undefined && amount <= 0) {
        return zeroPlaceholder;
      }
      return formatIdr(amount);
    },
  };
}

/**
 * Right-aligned percentage tax column (`11%`, `0%`, ...) for printable line-item tables.
 */
export function createPrintTaxColumn<TRow>(
  getTaxRate: (row: TRow) => number,
  header = "PPN",
): PrintTableColumn<TRow> {
  return {
    header,
    align: "right",
    cellClassName: "font-mono text-zinc-600",
    render: (row) => `${Math.round(getTaxRate(row) * 100)}%`,
  };
}
