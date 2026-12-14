"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { PrintInfoCard } from "./ErpPrintLayoutPrimitives";

export interface PrintTotalRow {
  label: string;
  value: string;
  valueClassName?: string;
}

export function PrintTotalsCard({
  rows,
  grandTotalLabel = "GRAND TOTAL",
  grandTotalValue,
  secondaryHighlight,
  compactRows = false,
}: {
  rows: readonly PrintTotalRow[];
  grandTotalLabel?: string;
  grandTotalValue: string;
  secondaryHighlight?: { label: string; value: string };
  compactRows?: boolean;
}) {
  return (
    <div className="flex flex-col justify-between overflow-hidden rounded-lg border border-zinc-200 bg-white text-xs">
      <div className={cn("p-3.5", compactRows ? "space-y-1.5" : "space-y-2")}>
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between text-zinc-600">
            <span>{row.label}</span>
            <span className={cn("font-mono font-semibold text-zinc-900", row.valueClassName)}>
              {row.value}
            </span>
          </div>
        ))}
      </div>
      <div className="space-y-1 border-t border-indigo-200 bg-indigo-50/80 px-3.5 py-2.5 text-[#29215c]">
        <div className="flex items-center justify-between text-sm font-extrabold">
          <span>{grandTotalLabel}</span>
          <span className="font-mono">{grandTotalValue}</span>
        </div>
        {secondaryHighlight ? (
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span>{secondaryHighlight.label}</span>
            <span className="font-mono">{secondaryHighlight.value}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export interface PrintTableColumn<TRow> {
  header: string;
  align?: "left" | "right";
  cellClassName?: string;
  render: (row: TRow, index: number) => ReactNode;
}

/**
 * Shared printable line-items table with high-contrast header and zebra row striping.
 */
export function PrintLineItemsTable<TRow>({
  rows,
  getRowKey,
  columns,
}: {
  rows: readonly TRow[];
  getRowKey: (row: TRow, index: number) => string;
  columns: readonly PrintTableColumn<TRow>[];
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-zinc-200">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="bg-[#262347] text-[10.5px] font-bold tracking-wider text-white uppercase [&_th]:bg-[#262347]">
            {columns.map((col) => (
              <th
                key={col.header}
                className={cn("px-3 py-2.5", col.align === "right" && "text-right")}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200 [&_tr]:break-inside-avoid">
          {rows.map((row, index) => (
            <tr
              key={getRowKey(row, index)}
              className={index % 2 === 1 ? "bg-zinc-50/80" : "bg-white"}
            >
              {columns.map((col) => (
                <td
                  key={col.header}
                  className={cn(
                    "px-3 py-2.5 align-top",
                    col.align === "right" && "text-right",
                    col.cellClassName,
                  )}
                >
                  {col.render(row, index)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface PrintSignatureBoxProps {
  title: string;
  signerName: string;
  caption: ReactNode;
  signatureUrl?: string | null;
  signatureAlt?: string;
  emptyPlaceholder?: string;
}

/**
 * Shared printable signature block used across Quotations and Purchase Orders.
 */
export function PrintSignatureBox({
  title,
  signerName,
  caption,
  signatureUrl,
  signatureAlt,
  emptyPlaceholder,
}: PrintSignatureBoxProps) {
  return (
    <PrintInfoCard title={title} tone="white">
      <div className="flex flex-col items-center justify-end p-4 text-center">
        <div className="flex h-20 w-full items-center justify-center">
          {signatureUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={signatureUrl}
              alt={signatureAlt ?? `Signature of ${signerName}`}
              className="max-h-[72px] max-w-[90%] w-auto object-contain"
            />
          ) : emptyPlaceholder ? (
            <span className="text-[10px] text-zinc-400 italic">{emptyPlaceholder}</span>
          ) : null}
        </div>
        <div className="mt-1.5 w-full max-w-56 border-t border-zinc-300 pt-1.5">
          <p className="text-xs font-bold text-zinc-900">{signerName}</p>
          <p className="mt-0.5 text-[10px] text-zinc-500">{caption}</p>
        </div>
      </div>
    </PrintInfoCard>
  );
}
