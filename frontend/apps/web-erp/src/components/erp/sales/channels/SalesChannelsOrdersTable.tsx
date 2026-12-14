"use client";

import type { SalesChannelOrderRecord } from "@japra/api-contract";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormButtons";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import {
  CHANNEL_ORDER_STATUS_META,
  CHANNEL_PROVIDER_LABEL,
  formatChannelCurrency,
} from "./salesChannelsHelpers";

interface SalesChannelsOrdersTableProps {
  orders: SalesChannelOrderRecord[];
  busyId: string | null;
  onResolveOrder: (orderId: string) => void;
}

export function SalesChannelsOrdersTable({
  orders,
  busyId,
  onResolveOrder,
}: SalesChannelsOrdersTableProps) {
  return (
    <section aria-labelledby="sales-channels-orders-heading" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="sales-channels-orders-heading"
          className="text-sm font-semibold text-ink"
        >
          Marketplace Orders &amp; Settlement Queue
        </h2>
        <span className="font-mono text-[11px] text-muted tabular-nums">
          {orders.length} {orders.length === 1 ? "order" : "orders"}
        </span>
      </div>

      <ErpTableShell
        minWidthClassName="min-w-[680px]"
        pagination={null}
        head={
          <tr>
            <th className="px-4 py-2.5">External Order</th>
            <th className="px-4 py-2.5">Provider</th>
            <th className="px-4 py-2.5 text-right">Gross</th>
            <th className="px-4 py-2.5 text-right">Net Settlement</th>
            <th className="px-4 py-2.5">Status</th>
            <th className="px-4 py-2.5 text-right">Action</th>
          </tr>
        }
      >
        {orders.length === 0 ? (
          <ErpTableEmptyRow colSpan={6} message="No marketplace orders synced yet." />
        ) : (
          orders.map((order) => {
            const statusMeta = CHANNEL_ORDER_STATUS_META[order.status] ?? {
              label: order.status,
              tone: "neutral" as const,
            };

            return (
              <tr key={order.id} className="hover:bg-surface-2/50">
                <td className="px-4 py-3 font-mono text-xs font-medium text-ink">
                  {order.external_order_id}
                </td>
                <td className="px-4 py-3 text-ink">
                  {CHANNEL_PROVIDER_LABEL[order.provider] ?? order.provider}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-ink tabular-nums">
                  {formatChannelCurrency(order.gross_amount)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-ink tabular-nums">
                  {formatChannelCurrency(order.net_settlement_amount)}
                </td>
                <td className="px-4 py-3">
                  <ErpStatusBadge tone={statusMeta.tone}>{statusMeta.label}</ErpStatusBadge>
                </td>
                <td className="px-4 py-3 text-right">
                  {order.status === "UNMAPPED_SKU_HOLD" ? (
                    <ErpButton
                      variant="warning"
                      size="xs"
                      disabled={busyId === order.id}
                      onClick={() => onResolveOrder(order.id)}
                    >
                      Re-check Mapping
                    </ErpButton>
                  ) : (
                    <span className="text-xs text-muted">—</span>
                  )}
                </td>
              </tr>
            );
          })
        )}
      </ErpTableShell>
    </section>
  );
}
