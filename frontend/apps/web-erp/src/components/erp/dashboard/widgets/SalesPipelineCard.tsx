"use client";

import type { DashboardSalesPipelineDto } from "@japra/api-contract";
import { formatCompactIdr } from "@/lib/workspace/formatters";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpMetricStrip, ErpQueueEmpty, ErpQueueRow } from "./ErpQueuePrimitives";

export function SalesPipelineCard({
  pipeline,
}: {
  pipeline: DashboardSalesPipelineDto;
}) {
  return (
    <ErpBentoCard
      title="Sales Pipeline & Performance"
      subtitle={`My 30d: ${formatCompactIdr(pipeline.my_sales_30d_amount)} (${pipeline.my_orders_30d_count} SO)`}
      icon="sales"
      iconToneClass="bg-tint-mint text-[var(--tint-ink-mint)]"
      badge={
        pipeline.expiring_quotations_count > 0 ? (
          <ErpTonePill tone="peach" className="px-2 tabular-nums">
            {pipeline.expiring_quotations_count} expiring ≤ 3d
          </ErpTonePill>
        ) : (
          <ErpTonePill tone="mint" className="px-2 tabular-nums">
            {pipeline.my_quote_conversion_pct.toFixed(0)}% conv
          </ErpTonePill>
        )
      }
      headerHref="/sales/orders"
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-3.5">
        <ErpMetricStrip
          bordered={false}
          items={[
            {
              id: "active-so",
              label: "Active Orders",
              value: pipeline.active_orders_count,
              sublabel: formatCompactIdr(pipeline.active_orders_amount),
            },
            {
              id: "my-30d",
              label: "My 30d Sales",
              value: formatCompactIdr(pipeline.my_sales_30d_amount),
              sublabel: `${pipeline.my_orders_30d_count} orders`,
            },
            {
              id: "conv",
              label: "Quote Win Rate",
              value: `${pipeline.my_quote_conversion_pct.toFixed(0)}%`,
              sublabel: "Last 30d",
            },
          ]}
        />

        <div className="space-y-2">
          {pipeline.expiring_quotations.map((q) => (
            <ErpQueueRow
              key={`q-${q.id}`}
              dotColorVar="var(--erp-coral)"
              primary={q.quotation_number}
              secondary={`${q.customer_name} · Exp ${q.valid_until}`}
              value={formatCompactIdr(q.total_amount)}
              statusLabel="Expiring"
              statusTone="danger"
              href="/sales/quotations"
            />
          ))}

          {pipeline.active_orders.map((so) => (
            <ErpQueueRow
              key={`so-${so.id}`}
              dotColorVar={
                so.status === "PENDING_APPROVAL" ? "var(--accent)" : "var(--erp-lime)"
              }
              primary={so.so_number}
              secondary={so.customer_name}
              value={formatCompactIdr(so.total_amount)}
              statusLabel={so.status.replaceAll("_", " ").toLowerCase()}
              statusTone={so.status === "PENDING_APPROVAL" ? "lavender" : "mint"}
              href="/sales/orders"
            />
          ))}

          {pipeline.expiring_quotations.length === 0 && pipeline.active_orders.length === 0 ? (
            <ErpQueueEmpty message="No expiring quotations or active B2B sales orders." />
          ) : null}
        </div>
      </div>
    </ErpBentoCard>
  );
}
