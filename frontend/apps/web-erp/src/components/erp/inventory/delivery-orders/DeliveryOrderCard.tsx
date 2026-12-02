"use client";

import type { DeliveryOrderDto } from "@japra/api-contract";
import {
  ErpDocumentCard,
  ErpDocumentCardLineRow,
} from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

function resolveDeliveryOrderTone(status: string): ErpStatusBadgeTone {
  switch (status) {
    case "DISPATCHED":
      return "mint";
    case "PARTIAL":
    case "PARTIAL_ON_HOLD":
      return "sky";
    case "HOLD_OOS_CONFLICT":
    case "CANCELLED":
      return "danger";
    default:
      return "neutral";
  }
}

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
          tone={resolveDeliveryOrderTone(order.status)}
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
