"use client";

import type { DashboardWarehouseOutboundDto } from "@japra/api-contract";
import { formatCompactIdr } from "@/lib/workspace/formatters";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpMetricStrip, ErpQueueEmpty, ErpQueueRow } from "./ErpQueuePrimitives";

export function WarehouseOutboundCard({
  outbound,
}: {
  outbound: DashboardWarehouseOutboundDto;
}) {
  const totalToShip = outbound.ready_to_ship_count + outbound.partial_delivered_count;

  return (
    <ErpBentoCard
      title="Outbound Delivery Queue"
      subtitle={`${outbound.dispatched_7d_count} DOs dispatched in 7d`}
      icon="sales"
      iconToneClass="bg-tint-mint text-[var(--tint-ink-mint)]"
      badge={
        outbound.hold_oos_count > 0 ? (
          <ErpTonePill tone="peach" className="px-2 tabular-nums">
            {outbound.hold_oos_count} OOS hold
          </ErpTonePill>
        ) : (
          <ErpTonePill tone="mint" className="px-2 tabular-nums">
            {totalToShip} ready
          </ErpTonePill>
        )
      }
      headerHref="/inventory/movements?tab=delivery-orders"
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-3.5">
        <ErpMetricStrip
          bordered={false}
          items={[
            { id: "ready", label: "Ready to Ship", value: outbound.ready_to_ship_count },
            { id: "partial", label: "Partial DO", value: outbound.partial_delivered_count },
            {
              id: "oos",
              label: "OOS Hold",
              value: outbound.hold_oos_count,
              valueClassName: outbound.hold_oos_count > 0 ? "text-danger-ink" : undefined,
            },
          ]}
        />

        <div className="space-y-2">
          {outbound.orders.length === 0 ? (
            <ErpQueueEmpty message="All confirmed B2B sales orders have been shipped." />
          ) : (
            outbound.orders.map((order) => (
              <ErpQueueRow
                key={order.id}
                dotColorVar={
                  order.status === "PARTIALLY_DELIVERED"
                    ? "var(--erp-tangerine)"
                    : "var(--erp-lime)"
                }
                primary={order.so_number}
                secondary={order.customer_name}
                value={formatCompactIdr(order.total_amount)}
                statusLabel={order.status === "PARTIALLY_DELIVERED" ? "Partial" : "Confirmed"}
                statusTone={order.status === "PARTIALLY_DELIVERED" ? "warning" : "mint"}
                href="/inventory/movements?tab=delivery-orders"
              />
            ))
          )}
        </div>
      </div>
    </ErpBentoCard>
  );
}
