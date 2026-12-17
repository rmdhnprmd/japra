"use client";

import type { DeliveryOrderDto } from "@japra/api-contract";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { InventoryExtraLinesPill } from "@/components/erp/inventory/shared/InventoryExtraLinesPill";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpRowExpandButton } from "@/components/erp/shared/ui/ErpRowExpandButton";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { cn } from "@/lib/utils";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";
import { buildDeliveryOrderRowActions } from "./buildDeliveryOrderRowActions";
import { DeliveryOrderExpandedRow } from "./DeliveryOrderExpandedRow";
import {
  DELIVERY_ORDER_TONE_OVERRIDES,
  formatDeliveryOrderLogisticsSubtitle,
  isDeliveryOrderMissingTracking,
  summarizeDeliveryOrderFulfillment,
} from "./deliveryOrderUtils";

interface DeliveryOrderTableRowProps {
  order: DeliveryOrderDto;
  isExpanded: boolean;
  canUpdateLogistics: boolean;
  onToggleExpand: (orderId: string) => void;
  onPrintDocument?: (order: DeliveryOrderDto) => void;
  onDownloadPdf?: (order: DeliveryOrderDto) => void;
  onEditLogistics?: (order: DeliveryOrderDto) => void;
}

/**
 * Desktop table row and expandable line breakdown for a single Delivery Order.
 */
export function DeliveryOrderTableRow({
  order,
  isExpanded,
  canUpdateLogistics,
  onToggleExpand,
  onPrintDocument,
  onDownloadPdf,
  onEditLogistics,
}: DeliveryOrderTableRowProps) {
  const router = useRouter();
  const summary = summarizeDeliveryOrderFulfillment(order);
  const progressTone =
    summary.backorderTotal > 0
      ? summary.dispatchedTotal > 0
        ? "warning"
        : "danger"
      : "positive";

  const dispatchedByName = order.dispatched_by_name?.trim() || null;
  const missingTracking = isDeliveryOrderMissingTracking(order);
  const courierSummary = formatDeliveryOrderLogisticsSubtitle(order);
  const singleLineProductId =
    order.lines.length === 1 ? order.lines[0]?.product_id : undefined;

  const rowActions = buildDeliveryOrderRowActions({
    order,
    canUpdateLogistics,
    onPrintDocument,
    onDownloadPdf,
    onEditLogistics,
    onViewDetails: () =>
      router.push(`/inventory/movements/delivery-orders/${order.id}`),
    onOpenSalesOrder: () => router.push(`/sales/orders/${order.sales_order_id}`),
    onViewProduct: singleLineProductId
      ? () => router.push(`/inventory/products/${singleLineProductId}`)
      : undefined,
    isExpanded,
    onToggleLines: () => onToggleExpand(order.id),
  });

  const customerName = order.customer_name?.trim() || "Customer";
  const customerPicName = order.customer_pic_name?.trim() || null;

  return (
    <>
      <tr className="transition-colors hover:bg-surface-2/60">
        <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px] tabular-nums text-ink">
          {formatDateTimeId(order.dispatched_at ?? order.created_at)}
        </td>

        <td className="px-3 py-3">
          <Link
            href={`/inventory/movements/delivery-orders/${order.id}`}
            className="whitespace-nowrap font-mono text-xs font-semibold text-ink transition-colors hover:text-accent hover:underline"
          >
            {order.do_number}
          </Link>
          <p className="mt-0.5 whitespace-nowrap text-[11px] text-muted">
            SO{" "}
            <Link
              href={`/sales/orders/${order.sales_order_id}`}
              className="font-mono text-accent/90 hover:text-accent hover:underline"
            >
              {order.so_number ?? "—"}
            </Link>
          </p>
        </td>

        <td className="px-3 py-3">
          <ErpUserCell
            src={order.customer_avatar_data_url}
            name={customerName}
            title={[customerName, customerPicName ? `PIC: ${customerPicName}` : null]
              .filter(Boolean)
              .join(" · ")}
            subtitle={customerPicName ? `PIC: ${customerPicName}` : undefined}
            subtitleClassName="truncate font-sans text-[11px]"
            size="sm"
            className="max-w-[240px]"
          />
        </td>

        <td className="px-3 py-3">
          {summary.primaryLine ? (
            <>
              <div className="flex min-w-0 items-center gap-1.5">
                <Link
                  href={`/inventory/products/${summary.primaryLine.product_id}`}
                  className="font-mono text-[11px] font-semibold text-accent hover:underline"
                >
                  {summary.primaryLine.sku ?? "—"}
                </Link>
                {summary.extraLineCount > 0 ? (
                  <InventoryExtraLinesPill
                    extraCount={summary.extraLineCount}
                    expanded={isExpanded}
                    controlsId={`do-lines-${order.id}`}
                    onToggle={() => onToggleExpand(order.id)}
                  />
                ) : null}
              </div>
              <Link
                href={`/inventory/products/${summary.primaryLine.product_id}`}
                className="block max-w-[220px] truncate font-medium text-ink transition-colors hover:text-accent hover:underline"
                title={summary.primaryLine.product_name ?? undefined}
              >
                {summary.primaryLine.product_name ?? "Product"}
              </Link>
            </>
          ) : (
            <span className="text-muted">—</span>
          )}
        </td>

        <td className="whitespace-nowrap px-3 py-3 text-right">
          <p className="font-mono text-xs tabular-nums">
            <span className="font-semibold text-ink">{summary.dispatchedTotal}</span>
            <span className="text-muted"> / {summary.requestedTotal}</span>
            <span className="ml-1 font-sans text-[10.5px] text-muted">
              {summary.uomLabel}
            </span>
          </p>
          <ErpProgressBar
            value={summary.dispatchedTotal}
            max={Math.max(summary.requestedTotal, 1)}
            height="xs"
            trackTone="line"
            tone={progressTone}
            className="ml-auto mt-1.5 w-20"
          />
          {summary.backorderTotal > 0 ? (
            <p className="mt-1 font-mono text-[10px] font-medium tabular-nums text-danger-ink">
              {summary.backorderTotal} backorder
            </p>
          ) : null}
        </td>

        <td className="px-3 py-3">
          {dispatchedByName ? (
            <ErpUserCell
              src={order.dispatched_by_avatar_data_url}
              name={dispatchedByName}
              title={[dispatchedByName, courierSummary].filter(Boolean).join(" · ")}
              subtitle={courierSummary ?? undefined}
              subtitleClassName={cn(
                "truncate font-sans text-[11px]",
                missingTracking && "text-warning-ink",
              )}
              size="sm"
              className="max-w-[220px]"
            />
          ) : courierSummary ? (
            <p
              className={cn(
                "max-w-[220px] truncate text-[11px]",
                missingTracking ? "text-warning-ink" : "text-muted",
              )}
              title={courierSummary}
            >
              {courierSummary}
            </p>
          ) : (
            <span className="text-muted">—</span>
          )}
        </td>

        <td className="whitespace-nowrap px-3 py-3">
          <ErpStatusBadge
            tone={resolveErpStatusTone(order.status, DELIVERY_ORDER_TONE_OVERRIDES)}
            mono={false}
            className="text-[10.5px]"
          >
            {formatEnumLabel(order.status)}
          </ErpStatusBadge>
        </td>

        <td className="whitespace-nowrap px-3 py-3 text-right">
          <div className="inline-flex items-center justify-end gap-1">
            <ErpRowExpandButton
              expanded={isExpanded}
              controlsId={`do-lines-${order.id}`}
              ariaLabel={`${isExpanded ? "Hide" : "Show"} details for ${order.do_number}`}
              onToggle={() => onToggleExpand(order.id)}
            />
            <ErpRowActionMenu
              ariaLabel={`Actions for delivery order ${order.do_number}`}
              menuLabel={`Actions for ${order.do_number}`}
              title="Delivery order actions"
              items={rowActions}
            />
          </div>
        </td>
      </tr>

      {isExpanded ? (
        <DeliveryOrderExpandedRow order={order} colSpan={8} />
      ) : null}
    </>
  );
}
