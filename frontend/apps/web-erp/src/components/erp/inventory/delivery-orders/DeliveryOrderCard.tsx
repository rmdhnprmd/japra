"use client";

import type { DeliveryOrderDto } from "@japra/api-contract";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { cn } from "@/lib/utils";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";
import { buildDeliveryOrderRowActions } from "./buildDeliveryOrderRowActions";
import {
  DELIVERY_ORDER_TONE_OVERRIDES,
  formatDeliveryOrderLogisticsSubtitle,
  isDeliveryOrderMissingTracking,
  summarizeDeliveryOrderFulfillment,
} from "./deliveryOrderUtils";

export function DeliveryOrderCard({
  order,
  canUpdateLogistics = false,
  onPrintDocument,
  onDownloadPdf,
  onEditLogistics,
}: {
  order: DeliveryOrderDto;
  canUpdateLogistics?: boolean;
  onPrintDocument?: (order: DeliveryOrderDto) => void;
  onDownloadPdf?: (order: DeliveryOrderDto) => void;
  onEditLogistics?: (order: DeliveryOrderDto) => void;
}) {
  const router = useRouter();
  const summary = summarizeDeliveryOrderFulfillment(order);
  const progressTone =
    summary.backorderTotal > 0
      ? summary.dispatchedTotal > 0
        ? "warning"
        : "danger"
      : "positive";
  const completionPct = Math.round(summary.completionRatio * 100);
  const customerName = order.customer_name?.trim() || "Customer";
  const customerPicName = order.customer_pic_name?.trim() || null;
  const dispatchedByName = order.dispatched_by_name?.trim() || null;
  const missingTracking = isDeliveryOrderMissingTracking(order);
  const courierSummary = formatDeliveryOrderLogisticsSubtitle(order);

  const quickActions = buildDeliveryOrderRowActions({
    order,
    canUpdateLogistics,
    onPrintDocument,
    onDownloadPdf,
    onEditLogistics,
    onViewDetails: () =>
      router.push(`/inventory/movements/delivery-orders/${order.id}`),
    onOpenSalesOrder: () => router.push(`/sales/orders/${order.sales_order_id}`),
  });

  return (
    <ErpDocumentCard
      documentNumber={order.do_number}
      badges={
        <ErpStatusBadge
          tone={resolveErpStatusTone(order.status, DELIVERY_ORDER_TONE_OVERRIDES)}
          mono={false}
          className="text-[10.5px]"
        >
          {formatEnumLabel(order.status)}
        </ErpStatusBadge>
      }
      subtitle={
        <ErpUserCell
          src={order.customer_avatar_data_url}
          name={customerName}
          subtitle={customerPicName ? `PIC: ${customerPicName}` : undefined}
          subtitleClassName="truncate font-sans text-[11px]"
          size="sm"
        />
      }
      meta={
        <>
          SO {order.so_number ?? "—"} · {formatDateTimeId(order.dispatched_at ?? order.created_at)}
          {!dispatchedByName && courierSummary ? ` · ${courierSummary}` : ""}
        </>
      }
      creatorSlot={
        dispatchedByName ? (
          <ErpUserCell
            layout="inline"
            size="xs"
            src={order.dispatched_by_avatar_data_url}
            name={dispatchedByName}
            subtitle={courierSummary ?? undefined}
            subtitleClassName={cn(
              "truncate font-sans text-[10.5px]",
              missingTracking && "text-warning-ink",
            )}
            title={[dispatchedByName, courierSummary].filter(Boolean).join(" · ")}
          />
        ) : undefined
      }
      totalAmount={
        <span className="tabular-nums">
          {summary.dispatchedTotal} / {summary.requestedTotal}
        </span>
      }
      breakdown={
        summary.backorderTotal > 0 ? (
          <span className="tabular-nums text-danger-ink">
            {summary.backorderTotal} backorder
          </span>
        ) : (
          summary.uomLabel
        )
      }
      summarySlot={
        <div className="flex items-center gap-2.5">
          <ErpProgressBar
            value={summary.dispatchedTotal}
            max={Math.max(summary.requestedTotal, 1)}
            height="xs"
            trackTone="line"
            tone={progressTone}
            className="w-24 shrink-0"
          />
          <span className="font-mono text-[11px] tabular-nums text-muted">
            {completionPct}% fulfilled
          </span>
        </div>
      }
      detailHref={`/inventory/movements/delivery-orders/${order.id}`}
      detailLabel="Details"
      quickActions={quickActions}
      quickActionsAriaLabel={`Quick actions for delivery order ${order.do_number}`}
    >
      {order.lines.length > 0 ? (
        <div className="divide-y divide-line/60 border-t border-line/60">
          {order.lines.map((line) => (
            <div
              key={line.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <div className="min-w-0 flex-1">
                <Link
                  href={`/inventory/products/${line.product_id}`}
                  className="font-mono text-[11px] font-semibold text-accent hover:underline"
                >
                  {line.sku ?? "—"}
                </Link>
                <Link
                  href={`/inventory/products/${line.product_id}`}
                  className="block truncate font-medium text-ink transition-colors hover:text-accent hover:underline"
                >
                  {line.product_name ?? "Product"}
                </Link>
              </div>
              <div className="shrink-0 text-right font-mono text-[11px] tabular-nums">
                <span className="font-medium text-ink">
                  {line.dispatched_qty}/{line.requested_qty} {line.uom_name}
                </span>
                {line.backorder_qty > 0 ? (
                  <p className="text-[10px] text-danger-ink">
                    {line.backorder_qty} backorder
                  </p>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </ErpDocumentCard>
  );
}

/** Responsive stacked card list for Outbound Delivery Orders below the `lg` breakpoint. */
export function DeliveryOrderMobileCards({
  orders,
  canUpdateLogistics = false,
  onPrintDocument,
  onDownloadPdf,
  onEditLogistics,
}: {
  orders: DeliveryOrderDto[];
  canUpdateLogistics?: boolean;
  onPrintDocument?: (order: DeliveryOrderDto) => void;
  onDownloadPdf?: (order: DeliveryOrderDto) => void;
  onEditLogistics?: (order: DeliveryOrderDto) => void;
}) {
  return (
    <div className="space-y-3 lg:hidden">
      {orders.map((doItem) => (
        <DeliveryOrderCard
          key={doItem.id}
          order={doItem}
          canUpdateLogistics={canUpdateLogistics}
          onPrintDocument={onPrintDocument}
          onDownloadPdf={onDownloadPdf}
          onEditLogistics={onEditLogistics}
        />
      ))}
      <ErpAttachedPagination />
    </div>
  );
}
