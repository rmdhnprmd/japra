"use client";

import type { DeliveryOrderDetailDto } from "@japra/api-contract";
import Link from "next/link";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  ErpDetailStatStrip,
  type ErpDetailSpecRow,
  type ErpDetailStatItem,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatEnumLabel, formatGroupedNumber } from "@/lib/workspace/formatters";
import {
  DELIVERY_ORDER_TONE_OVERRIDES,
  type DeliveryOrderFulfillmentSummary,
} from "./deliveryOrderUtils";

function buildDeliveryOrderAuditEntries(
  order: DeliveryOrderDetailDto,
): ErpDocumentAuditEntry[] {
  const isHold = order.status === "HOLD_OOS_CONFLICT";
  const isCancelled = order.status === "CANCELLED";

  return [
    {
      label: isCancelled
        ? "Delivery Order Cancelled"
        : isHold
          ? "Placed on OOS Hold"
          : "Dispatched & Posted",
      actor: order.dispatched_by_name?.trim() || "Warehouse",
      timestamp: order.dispatched_at ?? order.created_at,
    },
  ];
}

export function DeliveryOrderDetailSidebar({
  order,
  summary,
  cogsTotal,
}: {
  order: DeliveryOrderDetailDto;
  summary: DeliveryOrderFulfillmentSummary;
  cogsTotal: number;
}) {
  const dispatcherName = order.dispatched_by_name?.trim() || "Warehouse";
  const courierName = order.courier_name?.trim() || null;
  const trackingNumber = order.tracking_number?.trim() || null;
  const isCancelled = order.status === "CANCELLED";
  const completionPct = Math.round(summary.completionRatio * 100);
  const progressTone =
    summary.backorderTotal > 0
      ? summary.dispatchedTotal > 0
        ? "warning"
        : "danger"
      : "positive";

  const breakdownRows: ErpDetailSpecRow[] = [
    {
      label: "Line Items",
      value: formatGroupedNumber(order.lines.length),
      mono: true,
    },
    {
      label: "Dispatched Qty",
      value: formatGroupedNumber(summary.dispatchedTotal),
      mono: true,
      tone: summary.dispatchedTotal > 0 ? "positive" : "muted",
    },
    {
      label: "Backorder Qty",
      value: formatGroupedNumber(summary.backorderTotal),
      mono: true,
      tone: summary.backorderTotal > 0 ? "danger" : "muted",
    },
  ];

  const statItems: ErpDetailStatItem[] = [
    { label: "Requested", value: formatGroupedNumber(summary.requestedTotal) },
    {
      label: "Dispatched",
      value: (
        <span
          className={
            summary.dispatchedTotal > 0
              ? "text-[var(--tint-ink-mint)]"
              : "text-muted"
          }
        >
          {formatGroupedNumber(summary.dispatchedTotal)}
        </span>
      ),
    },
    {
      label: "Backorder",
      value: (
        <span
          className={
            summary.backorderTotal > 0 ? "text-danger-ink" : "text-muted"
          }
        >
          {formatGroupedNumber(summary.backorderTotal)}
        </span>
      ),
    },
  ];

  const specRows: ErpDetailSpecRow[] = [
    { label: "DO No.", value: order.do_number, mono: true },
    {
      label: "Status",
      value: (
        <ErpStatusBadge
          tone={resolveErpStatusTone(order.status, DELIVERY_ORDER_TONE_OVERRIDES)}
        >
          {formatEnumLabel(order.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Source SO",
      value: order.sales_order_id ? (
        <Link
          href={`/sales/orders/${order.sales_order_id}`}
          className="text-accent hover:underline"
        >
          {order.so_number ?? order.sales_order_id}
        </Link>
      ) : (
        "—"
      ),
      mono: Boolean(order.sales_order_id),
      tone: order.sales_order_id ? "default" : "muted",
    },
    {
      label: "Courier",
      value: courierName ?? "Not specified",
      tone: courierName ? "default" : "muted",
    },
    {
      label: "Tracking No.",
      value: trackingNumber ?? "Pending",
      mono: Boolean(trackingNumber),
      tone: trackingNumber ? "default" : "warning",
    },
    {
      label: "Dispatched By",
      value: dispatcherName,
      avatar: {
        src: order.dispatched_by_avatar_data_url,
        name: dispatcherName,
      },
    },
  ];

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel={isCancelled ? "Cancelled COGS Value" : "COGS Valuation"}
          total={cogsTotal}
          totalTone={isCancelled ? "muted" : "default"}
          summaryText={`${order.lines.length} line ${order.lines.length === 1 ? "item" : "items"} · ${formatGroupedNumber(summary.dispatchedTotal)} ${summary.uomLabel} dispatched`}
          breakdownRows={breakdownRows}
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Fulfillment Summary">
        <ErpDetailStatStrip className="border-t-0 pt-0" items={statItems} />
        <div className="mt-4 flex items-center gap-2.5">
          <ErpProgressBar
            value={summary.dispatchedTotal}
            max={Math.max(summary.requestedTotal, 1)}
            height="xs"
            trackTone="line"
            tone={progressTone}
            className="flex-1"
          />
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted">
            {completionPct}% fulfilled
          </span>
        </div>
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Document & Logistics">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={buildDeliveryOrderAuditEntries(order)}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
