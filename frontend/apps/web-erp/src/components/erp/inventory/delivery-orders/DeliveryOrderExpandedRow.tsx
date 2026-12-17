"use client";

import type { DeliveryOrderDto } from "@japra/api-contract";
import {
  InventoryExpandedLineRow,
  InventoryExpandedProductCell,
  InventoryExpandedSkuCell,
  type InventoryExpandedLineColumn,
} from "@/components/erp/inventory/shared/InventoryExpandedLineRow";
import { cn } from "@/lib/utils";

interface DeliveryOrderExpandedRowProps {
  order: DeliveryOrderDto;
  colSpan: number;
}

const DO_COLUMNS: ReadonlyArray<InventoryExpandedLineColumn> = [
  { label: "SKU" },
  { label: "Product" },
  { label: "Requested", align: "right" },
  { label: "Dispatched", align: "right" },
  { label: "Backorder", align: "right" },
];

/**
 * Expandable desktop table detail panel showing per-SKU delivery quantities
 * and outbound courier/tracking metadata.
 */
export function DeliveryOrderExpandedRow({
  order,
  colSpan,
}: DeliveryOrderExpandedRowProps) {
  const hasLogisticsMeta = Boolean(
    order.courier_name || order.tracking_number || order.notes,
  );

  return (
    <InventoryExpandedLineRow
      id={`do-lines-${order.id}`}
      colSpan={colSpan}
      columns={DO_COLUMNS}
      rows={order.lines.map((line) => (
        <tr key={line.id}>
          <InventoryExpandedSkuCell productId={line.product_id} sku={line.sku} />
          <InventoryExpandedProductCell
            productId={line.product_id}
            productName={line.product_name}
          />
          <td className="whitespace-nowrap py-2 px-3 text-right font-mono tabular-nums text-muted">
            {line.requested_qty} {line.uom_name}
          </td>
          <td className="whitespace-nowrap py-2 px-3 text-right font-mono font-semibold tabular-nums text-ink">
            {line.dispatched_qty} {line.uom_name}
          </td>
          <td
            className={cn(
              "whitespace-nowrap py-2 pl-3 text-right font-mono tabular-nums",
              line.backorder_qty > 0
                ? "font-semibold text-danger-ink"
                : "text-muted/60",
            )}
          >
            {line.backorder_qty}
          </td>
        </tr>
      ))}
      meta={
        hasLogisticsMeta ? (
          <>
            {order.courier_name ? (
              <span>
                Courier:{" "}
                <span className="font-medium text-ink">{order.courier_name}</span>
              </span>
            ) : null}
            {order.tracking_number ? (
              <span>
                Tracking:{" "}
                <span className="font-mono font-medium text-ink">
                  {order.tracking_number}
                </span>
              </span>
            ) : null}
            {order.notes ? (
              <span>
                Notes: <span className="text-ink">{order.notes}</span>
              </span>
            ) : null}
          </>
        ) : undefined
      }
    />
  );
}
