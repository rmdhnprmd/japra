"use client";

import type { DeliveryOrderDto } from "@japra/api-contract";
import {
  ErpDocumentCard,
  ErpDocumentCardLineRow,
} from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

const DELIVERY_ORDER_TONE_OVERRIDES = {
  DISPATCHED: "mint",
  PARTIAL_ON_HOLD: "sky",
  HOLD_OOS_CONFLICT: "danger",
} as const;

export function DeliveryOrderCard({ order }: { order: DeliveryOrderDto }) {
  return (
    <ErpDocumentCard
      documentNumber={order.do_number}
      subtitle={
        <>
          SO: {order.so_number ?? "—"} · {order.customer_name ?? "Customer"} ·{" "}
          {order.branch_name ?? "Branch"}
        </>
      }
      meta={
        <>
          {formatDateTimeId(order.dispatched_at ?? order.created_at)}
          {order.dispatched_by_name ? ` by ${order.dispatched_by_name}` : ""}
          {order.courier_name ? ` · Courier: ${order.courier_name}` : ""}
          {order.tracking_number ? ` (${order.tracking_number})` : ""}
        </>
      }
      headerRight={
        <ErpStatusBadge
          tone={resolveErpStatusTone(order.status, DELIVERY_ORDER_TONE_OVERRIDES)}
          mono={false}
          className="text-[10.5px]"
        >
          {formatEnumLabel(order.status)}
        </ErpStatusBadge>
      }
    >
      {order.lines.map((line) => (
        <ErpDocumentCardLineRow
          key={line.id}
          sku={line.sku}
          name={line.product_name}
          metrics={`Requested: ${line.requested_qty} · Dispatched: ${line.dispatched_qty} · Backorder: ${line.backorder_qty}`}
        />
      ))}
    </ErpDocumentCard>
  );
}
