"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import {
  InventoryExpandedLineRow,
  InventoryExpandedProductCell,
  InventoryExpandedSkuCell,
  type InventoryExpandedLineColumn,
} from "@/components/erp/inventory/shared/InventoryExpandedLineRow";
import { cn } from "@/lib/utils";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import {
  TransferReceiveForm,
  type TransferReceivePayload,
} from "./TransferReceiveForm";

interface TransferExpandedRowProps {
  transfer: BranchTransferDto;
  colSpan: number;
  tenantTimezone?: string | null;
  canReceive: boolean;
  isReceiving: boolean;
  submitting: boolean;
  onReceive: (transferId: string, payload: TransferReceivePayload) => Promise<boolean>;
  onCloseReceive: () => void;
}

const TRANSFER_COLUMNS: ReadonlyArray<InventoryExpandedLineColumn> = [
  { label: "SKU" },
  { label: "Product" },
  { label: "Requested", align: "right" },
  { label: "Sent", align: "right" },
  { label: "Received", align: "right" },
  { label: "Unit Cost", align: "right" },
  { label: "Subtotal", align: "right" },
];

/**
 * Expandable desktop table detail panel showing per-SKU transfer quantities,
 * valuation breakdown, operational metadata, and optional inline receipt form.
 */
export function TransferExpandedRow({
  transfer,
  colSpan,
  tenantTimezone,
  canReceive,
  isReceiving,
  submitting,
  onReceive,
  onCloseReceive,
}: TransferExpandedRowProps) {
  const hasMeta = Boolean(
    transfer.dispatched_by_name ||
      transfer.received_by_name ||
      transfer.shortage_resolution ||
      transfer.over_receive_resolution ||
      transfer.notes,
  );

  return (
    <InventoryExpandedLineRow
      id={`trf-lines-${transfer.id}`}
      colSpan={colSpan}
      cellPaddingClassName="px-6 py-4"
      columns={TRANSFER_COLUMNS}
      rows={transfer.lines.map((line) => {
        const effectiveQty =
          line.dispatched_qty > 0 ? line.dispatched_qty : line.requested_qty;
        const lineSubtotal = effectiveQty * line.unit_cost_snapshot;
        const uomSuffix = line.base_uom ? ` ${line.base_uom}` : "";
        const hasShortageOrExcess =
          line.dispatched_qty > 0 &&
          line.received_qty > 0 &&
          line.received_qty !== line.dispatched_qty;

        return (
          <tr key={line.id}>
            <InventoryExpandedSkuCell productId={line.product_id} sku={line.sku} />
            <InventoryExpandedProductCell
              productId={line.product_id}
              productName={line.product_name}
            />
            <td className="whitespace-nowrap py-2 px-3 text-right font-mono tabular-nums text-muted">
              {line.requested_qty}
              {uomSuffix}
            </td>
            <td className="whitespace-nowrap py-2 px-3 text-right font-mono tabular-nums text-ink">
              {line.dispatched_qty}
              {uomSuffix}
            </td>
            <td
              className={cn(
                "whitespace-nowrap py-2 px-3 text-right font-mono font-semibold tabular-nums",
                hasShortageOrExcess
                  ? "text-danger-ink"
                  : line.received_qty > 0
                    ? "text-ink"
                    : "text-muted/60",
              )}
            >
              {line.received_qty}
              {uomSuffix}
            </td>
            <td className="whitespace-nowrap py-2 px-3 text-right font-mono tabular-nums text-muted">
              {formatIdr(line.unit_cost_snapshot)}
            </td>
            <td className="whitespace-nowrap py-2 pl-3 text-right font-mono font-semibold tabular-nums text-ink">
              {formatIdr(lineSubtotal)}
            </td>
          </tr>
        );
      })}
      meta={
        hasMeta ? (
          <>
            {transfer.dispatched_by_name ? (
              <span>
                Dispatched by{" "}
                <span className="font-medium text-ink">{transfer.dispatched_by_name}</span>
                {transfer.dispatched_at ? (
                  <span className="ml-1 font-mono text-[10.5px]">
                    ({formatDateTimeId(transfer.dispatched_at, "—", tenantTimezone)})
                  </span>
                ) : null}
              </span>
            ) : null}
            {transfer.received_by_name ? (
              <span>
                Received by{" "}
                <span className="font-medium text-ink">{transfer.received_by_name}</span>
                {transfer.received_at ? (
                  <span className="ml-1 font-mono text-[10.5px]">
                    ({formatDateTimeId(transfer.received_at, "—", tenantTimezone)})
                  </span>
                ) : null}
              </span>
            ) : null}
            {transfer.shortage_resolution ? (
              <span>
                Shortage:{" "}
                <span className="font-medium text-ink">
                  {formatEnumLabel(transfer.shortage_resolution)}
                </span>
              </span>
            ) : null}
            {transfer.over_receive_resolution ? (
              <span>
                Excess:{" "}
                <span className="font-medium text-ink">
                  {formatEnumLabel(transfer.over_receive_resolution)}
                </span>
              </span>
            ) : null}
            {transfer.notes ? (
              <span>
                Notes: <span className="text-ink">{transfer.notes}</span>
              </span>
            ) : null}
          </>
        ) : undefined
      }
      footer={
        isReceiving && canReceive ? (
          <TransferReceiveForm
            transfer={transfer}
            submitting={submitting}
            onReceive={onReceive}
            onDone={onCloseReceive}
            onCancel={onCloseReceive}
          />
        ) : null
      }
    />
  );
}
