"use client";

import type { DashboardBranchInboundQueueDto } from "@japra/api-contract";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpMetricStrip, ErpQueueEmpty, ErpQueueRow } from "./ErpQueuePrimitives";

export function BranchInboundQueueCard({
  queue,
}: {
  queue: DashboardBranchInboundQueueDto;
}) {
  const totalPending =
    queue.open_purchase_orders_count +
    queue.inbound_transfers_count +
    queue.active_opnames_count;

  return (
    <ErpBentoCard
      title="Inbound & Stock Queue"
      subtitle={`${queue.recent_grn_7d_count} GRNs received in 7d`}
      icon="inventory"
      iconToneClass="bg-tint-sky text-[var(--tint-ink-sky)]"
      badge={
        <ErpTonePill className="px-2 tabular-nums">
          {totalPending} active
        </ErpTonePill>
      }
      headerHref="/inventory"
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-3.5">
        <ErpMetricStrip
          bordered={false}
          items={[
            { id: "open-po", label: "Open POs", value: queue.open_purchase_orders_count },
            { id: "transfers-in", label: "Transfers In", value: queue.inbound_transfers_count },
            { id: "opnames", label: "Opnames", value: queue.active_opnames_count },
          ]}
        />

        <div className="space-y-2">
          {queue.queue_items.length === 0 ? (
            <ErpQueueEmpty message="No pending inbound deliveries or stock counts." />
          ) : (
            queue.queue_items.map((item) => {
              const colorVar =
                item.type === "TRANSFER_IN"
                  ? "var(--erp-sky)"
                  : item.type === "OPNAME"
                    ? "var(--accent)"
                    : "var(--erp-tangerine)";
              return (
                <ErpQueueRow
                  key={item.id}
                  dotColorVar={colorVar}
                  primary={item.reference}
                  secondary={item.subtitle}
                  statusLabel={item.status}
                  href={item.href}
                />
              );
            })
          )}
        </div>
      </div>
    </ErpBentoCard>
  );
}
