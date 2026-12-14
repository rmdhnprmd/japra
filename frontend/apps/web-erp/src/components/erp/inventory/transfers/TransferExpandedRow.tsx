"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import Link from "next/link";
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
    <tr id={`trf-lines-${transfer.id}`} className="bg-surface-2/35">
      <td colSpan={colSpan} className="px-6 py-4">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11.5px]">
            <thead>
              <tr className="border-b border-line/60 font-mono text-[10px] uppercase tracking-wider text-muted">
                <th className="py-1.5 pr-4 font-medium">SKU</th>
                <th className="py-1.5 pr-4 font-medium">Product</th>
                <th className="py-1.5 px-3 text-right font-medium">Requested</th>
                <th className="py-1.5 px-3 text-right font-medium">Sent</th>
                <th className="py-1.5 px-3 text-right font-medium">Received</th>
                <th className="py-1.5 px-3 text-right font-medium">Unit Cost</th>
                <th className="py-1.5 pl-3 text-right font-medium">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/50">
              {transfer.lines.map((line) => {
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
                    <td className="whitespace-nowrap py-2 pr-4 font-mono text-[11px]">
                      <Link
                        href={`/inventory/products/${line.product_id}`}
                        className="font-semibold text-accent hover:underline"
                      >
                        {line.sku ?? "—"}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">
                      <Link
                        href={`/inventory/products/${line.product_id}`}
                        className="font-medium text-ink transition-colors hover:text-accent hover:underline"
                      >
                        {line.product_name ?? "Product"}
                      </Link>
                    </td>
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
            </tbody>
          </table>
        </div>

        {hasMeta ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line/60 pt-2.5 text-[11px] text-muted">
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
          </div>
        ) : null}

        {isReceiving && canReceive ? (
          <TransferReceiveForm
            transfer={transfer}
            submitting={submitting}
            onReceive={onReceive}
            onDone={onCloseReceive}
            onCancel={onCloseReceive}
          />
        ) : null}
      </td>
    </tr>
  );
}
