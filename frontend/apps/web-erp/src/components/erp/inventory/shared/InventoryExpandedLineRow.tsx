"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface InventoryExpandedLineColumn {
  label: string;
  align?: "left" | "right";
  className?: string;
}

interface InventoryExpandedLineRowProps {
  id: string;
  colSpan: number;
  columns: ReadonlyArray<InventoryExpandedLineColumn>;
  rows: ReactNode;
  meta?: ReactNode;
  footer?: ReactNode;
  cellPaddingClassName?: string;
}

/**
 * Shared expandable desktop table detail panel for inventory line-item breakdowns
 * (Delivery Orders, Branch Transfers).
 */
export function InventoryExpandedLineRow({
  id,
  colSpan,
  columns,
  rows,
  meta,
  footer,
  cellPaddingClassName = "px-6 py-3.5",
}: InventoryExpandedLineRowProps) {
  return (
    <tr id={id} className="bg-surface-2/35">
      <td colSpan={colSpan} className={cellPaddingClassName}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11.5px]">
            <thead>
              <tr className="border-b border-line/60 font-mono text-[10px] uppercase tracking-wider text-muted">
                {columns.map((col, idx) => {
                  const isLast = idx === columns.length - 1;
                  const alignRight = col.align === "right";
                  return (
                    <th
                      key={col.label}
                      className={cn(
                        "py-1.5 font-medium",
                        alignRight
                          ? isLast
                            ? "pl-3 text-right"
                            : "px-3 text-right"
                          : "pr-4",
                        col.className,
                      )}
                    >
                      {col.label}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-line/50">{rows}</tbody>
          </table>
        </div>

        {meta ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line/60 pt-2.5 text-[11px] text-muted">
            {meta}
          </div>
        ) : null}

        {footer}
      </td>
    </tr>
  );
}

export function InventoryExpandedSkuCell({
  productId,
  sku,
}: {
  productId: string;
  sku?: string | null;
}) {
  return (
    <td className="whitespace-nowrap py-2 pr-4 font-mono text-[11px]">
      <Link
        href={`/inventory/products/${productId}`}
        className="font-semibold text-accent hover:underline"
      >
        {sku ?? "—"}
      </Link>
    </td>
  );
}

export function InventoryExpandedProductCell({
  productId,
  productName,
}: {
  productId: string;
  productName?: string | null;
}) {
  return (
    <td className="py-2 pr-4">
      <Link
        href={`/inventory/products/${productId}`}
        className="font-medium text-ink transition-colors hover:text-accent hover:underline"
      >
        {productName ?? "Product"}
      </Link>
    </td>
  );
}
