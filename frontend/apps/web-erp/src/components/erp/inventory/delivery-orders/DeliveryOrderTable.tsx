"use client";

import type { DeliveryOrderDto } from "@japra/api-contract";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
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
  type DeliveryOrderSortKey,
} from "./deliveryOrderUtils";

interface DeliveryOrderTableProps {
  orders: DeliveryOrderDto[];
  sortKey: DeliveryOrderSortKey | null;
  sortDir: ErpSortDir;
  onToggleSort: (column: DeliveryOrderSortKey) => void;
  canUpdateLogistics?: boolean;
  onPrintDocument?: (order: DeliveryOrderDto) => void;
  onDownloadPdf?: (order: DeliveryOrderDto) => void;
  onEditLogistics?: (order: DeliveryOrderDto) => void;
}

/**
 * Desktop Outbound Delivery Orders table built on ErpTableShell with inline
 * expandable SKU breakdowns, fulfillment progress, and quick row actions.
 */
export function DeliveryOrderTable({
  orders,
  sortKey,
  sortDir,
  onToggleSort,
  canUpdateLogistics = false,
  onPrintDocument,
  onDownloadPdf,
  onEditLogistics,
}: DeliveryOrderTableProps) {
  const router = useRouter();
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  const toggleRow = (orderId: string) => {
    setExpandedRows((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  return (
    <ErpTableShell
      className="hidden lg:block"
      minWidthClassName="min-w-[1060px] border-collapse"
      head={
        <tr className="tracking-wider">
          <ErpSortableTableHeader
            label="Date"
            column="dispatched_at"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
          />
          <ErpSortableTableHeader
            label="Delivery Order"
            column="do_number"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
          />
          <ErpSortableTableHeader
            label="Customer"
            column="customer"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
          />
          <th className="min-w-[200px] whitespace-nowrap px-3 py-3">Items</th>
          <ErpSortableTableHeader
            label="Fulfillment"
            column="fulfillment"
            activeKey={sortKey}
            activeDir={sortDir}
            align="right"
            onToggle={onToggleSort}
          />
          <ErpSortableTableHeader
            label="Dispatched By"
            column="dispatched_by"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
          />
          <ErpSortableTableHeader
            label="Status"
            column="status"
            activeKey={sortKey}
            activeDir={sortDir}
            onToggle={onToggleSort}
          />
          <th className="w-[84px] whitespace-nowrap px-3 py-3 text-right">Actions</th>
        </tr>
      }
    >
      {orders.map((order) => {
        const summary = summarizeDeliveryOrderFulfillment(order);
        const isExpanded = Boolean(expandedRows[order.id]);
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
          onToggleLines: () => toggleRow(order.id),
        });

        const hasLogisticsMeta = Boolean(
          order.courier_name || order.tracking_number || order.notes,
        );
        const customerName = order.customer_name?.trim() || "Customer";
        const customerPicName = order.customer_pic_name?.trim() || null;

        return (
          <Fragment key={order.id}>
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
                        <button
                          type="button"
                          onClick={() => toggleRow(order.id)}
                          aria-expanded={isExpanded}
                          aria-controls={`do-lines-${order.id}`}
                          className="shrink-0 cursor-pointer rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-muted transition-colors hover:border-line-strong hover:text-ink"
                        >
                          +{summary.extraLineCount} more
                        </button>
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
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={`do-lines-${order.id}`}
                    aria-label={`${isExpanded ? "Hide" : "Show"} details for ${order.do_number}`}
                    onClick={() => toggleRow(order.id)}
                    className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                  >
                    <ChevronDown
                      className={cn(
                        "size-3.5 duration-200 motion-safe:transition-transform",
                        isExpanded && "rotate-180 text-ink",
                      )}
                      aria-hidden
                    />
                  </button>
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
              <tr id={`do-lines-${order.id}`} className="bg-surface-2/35">
                <td colSpan={8} className="px-6 py-3.5">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11.5px]">
                      <thead>
                        <tr className="border-b border-line/60 font-mono text-[10px] uppercase tracking-wider text-muted">
                          <th className="py-1.5 pr-4 font-medium">SKU</th>
                          <th className="py-1.5 pr-4 font-medium">Product</th>
                          <th className="py-1.5 px-3 text-right font-medium">Requested</th>
                          <th className="py-1.5 px-3 text-right font-medium">Dispatched</th>
                          <th className="py-1.5 pl-3 text-right font-medium">Backorder</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/50">
                        {order.lines.map((line) => (
                          <tr key={line.id}>
                            <td className="whitespace-nowrap py-2 pr-4 font-mono text-[11px]">
                              <Link
                                href={`/inventory/products/${line.product_id}`}
                                className="font-semibold text-accent hover:underline"
                              >
                                {line.sku ?? "—"}
                              </Link>
                            </td>
                            <td className="py-2 pr-4">
                              <Link
                                href={`/inventory/products/${line.product_id}`}
                                className="font-medium text-ink transition-colors hover:text-accent hover:underline"
                              >
                                {line.product_name ?? "Product"}
                              </Link>
                            </td>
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
                      </tbody>
                    </table>
                  </div>

                  {hasLogisticsMeta ? (
                    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line/60 pt-2.5 text-[11px] text-muted">
                      {order.courier_name ? (
                        <span>
                          Courier: <span className="font-medium text-ink">{order.courier_name}</span>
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
                    </div>
                  ) : null}
                </td>
              </tr>
            ) : null}
          </Fragment>
        );
      })}
    </ErpTableShell>
  );
}
