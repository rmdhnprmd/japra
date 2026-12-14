"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import { InventoryDetailProductCell } from "@/components/erp/inventory/shared/InventoryDetailBlocks";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpDetailNotesBlock } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";
import type { TransferSummary } from "./transferUtils";

/**
 * Read-only line-item breakdown and valuation table for a Branch Transfer detail view.
 */
export function TransferDetailLinesSection({
  transfer,
  summary,
}: {
  transfer: BranchTransferDto;
  summary: TransferSummary;
}) {
  const itemWord = transfer.lines.length === 1 ? "item" : "items";
  const showVariance =
    transfer.status !== "DRAFT" &&
    transfer.status !== "PENDING_APPROVAL" &&
    transfer.status !== "IN_TRANSIT";

  return (
    <ErpSplitFormSection
      title="Transfer Line Items"
      description="Requested, dispatched, and received quantities with moving-average unit cost snapshots."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {transfer.lines.length} {itemWord} ·{" "}
          {formatGroupedNumber(
            summary.dispatchedTotal > 0
              ? summary.dispatchedTotal
              : summary.requestedTotal,
          )}{" "}
          {summary.uomLabel}
        </span>
      }
    >
      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Product</th>
            <th className="px-4 py-2.5 text-right">Requested</th>
            <th className="px-4 py-2.5 text-right">Dispatched</th>
            <th className="px-4 py-2.5 text-right">Received</th>
            <th className="px-4 py-2.5 text-right">Variance</th>
            <th className="px-4 py-2.5 text-right">Unit Cost</th>
            <th className="px-4 py-2.5 text-right">Line Value</th>
          </tr>
        }
      >
        {transfer.lines.map((line) => {
          const effectiveQty =
            line.dispatched_qty > 0 ? line.dispatched_qty : line.requested_qty;
          const lineValue =
            (Number(effectiveQty) || 0) * (Number(line.unit_cost_snapshot) || 0);
          const variance =
            showVariance && line.dispatched_qty > 0
              ? Math.round((line.received_qty - line.dispatched_qty) * 10000) /
                10000
              : null;
          const uomSuffix = line.base_uom ? ` ${line.base_uom}` : "";

          return (
            <tr key={line.id} className="transition-colors hover:bg-surface-2/30">
              <td className="px-4 py-3">
                <InventoryDetailProductCell
                  productId={line.product_id}
                  productName={line.product_name}
                  sku={line.sku}
                  notes={line.notes}
                />
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
                {formatGroupedNumber(line.requested_qty)}
                {uomSuffix}
              </td>
              <td
                className={
                  line.dispatched_qty > 0
                    ? "whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums text-ink"
                    : "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted"
                }
              >
                {formatGroupedNumber(line.dispatched_qty)}
                {uomSuffix}
              </td>
              <td
                className={
                  line.received_qty > 0
                    ? "whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums text-[var(--tint-ink-mint)]"
                    : "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted"
                }
              >
                {formatGroupedNumber(line.received_qty)}
                {uomSuffix}
              </td>
              <td
                className={
                  variance === null || variance === 0
                    ? "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted"
                    : variance < 0
                      ? "whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums text-danger-ink"
                      : "whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums text-[var(--tint-ink-amber)]"
                }
              >
                {variance === null
                  ? "—"
                  : variance === 0
                    ? "0"
                    : `${variance > 0 ? "+" : ""}${formatGroupedNumber(variance)}`}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
                {formatIdr(line.unit_cost_snapshot)}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                {formatIdr(lineValue)}
              </td>
            </tr>
          );
        })}
      </ErpTableShell>

      <ErpDetailNotesBlock title="Transfer Notes" notes={transfer.notes} />
    </ErpSplitFormSection>
  );
}
