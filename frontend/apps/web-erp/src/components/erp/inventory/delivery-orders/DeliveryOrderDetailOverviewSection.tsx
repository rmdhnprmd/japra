"use client";

import type { DeliveryOrderDetailDto } from "@japra/api-contract";
import {
  AlertTriangle,
  CalendarClock,
  FileText,
  MapPin,
  Truck,
} from "lucide-react";
import Link from "next/link";
import {
  SalesDetailBranchField,
  SalesDetailCustomerIdentityHeader,
  SalesDetailCustomerPicField,
} from "@/components/erp/sales/shared/SalesDetailBlocks";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpCopyButton } from "@/components/erp/shared/ui/ErpCopyButton";
import { formatDateTimeId, formatGroupedNumber } from "@/lib/workspace/formatters";
import type { DeliveryOrderFulfillmentSummary } from "./deliveryOrderUtils";

export function DeliveryOrderDetailOverviewSection({
  order,
  summary,
}: {
  order: DeliveryOrderDetailDto;
  summary: DeliveryOrderFulfillmentSummary;
}) {
  const dispatcherName = order.dispatched_by_name?.trim() || "Warehouse";
  const courierName = order.courier_name?.trim() || null;
  const trackingNumber = order.tracking_number?.trim() || null;
  const shippingAddress = order.customer_address?.trim() || null;
  const dispatchTimestamp = order.dispatched_at ?? order.created_at;
  const isOosHold = order.status === "HOLD_OOS_CONFLICT";
  const showBackorderCallout = isOosHold || summary.backorderTotal > 0;

  return (
    <section
      aria-label="Customer and delivery dispatch overview"
      className="py-7 first:pt-0"
    >
      <SalesDetailCustomerIdentityHeader
        customerId={order.customer_id}
        customerName={order.customer_name}
        customerCode={order.customer_code}
        customerAvatarDataUrl={order.customer_avatar_data_url}
        customerLocationName={order.customer_location_name}
        documentNumber={order.do_number}
        documentNumberLabel="DO number"
      />

      {showBackorderCallout ? (
        <ErpCallout
          tone={isOosHold ? "danger" : "warning"}
          size="sm"
          icon={<AlertTriangle className="size-4 shrink-0" aria-hidden />}
          className="mt-6"
        >
          <div>
            <p className="font-semibold">
              {isOosHold
                ? "Held due to insufficient branch stock at dispatch."
                : `Partial fulfillment · ${formatGroupedNumber(summary.backorderTotal)} ${summary.uomLabel} on backorder`}
            </p>
            <p className="mt-0.5 text-xs">
              Remaining quantities can be dispatched in a follow-up Delivery Order from the
              source Sales Order once stock is replenished.
            </p>
          </div>
        </ErpCallout>
      ) : null}

      <ErpDetailFieldGrid className="mt-7">
        <ErpDetailField
          icon={FileText}
          label="Source Sales Order"
          mono={Boolean(order.sales_order_id)}
          muted={!order.sales_order_id}
        >
          {order.sales_order_id ? (
            <Link
              href={`/sales/orders/${order.sales_order_id}`}
              className="text-accent transition hover:underline"
            >
              {order.so_number ?? order.sales_order_id}
            </Link>
          ) : (
            "Not linked"
          )}
        </ErpDetailField>

        <ErpDetailField
          icon={Truck}
          label="Courier & Tracking"
          muted={!courierName && !trackingNumber}
        >
          {courierName || trackingNumber ? (
            <div className="min-w-0 space-y-0.5">
              <p className="truncate font-medium text-ink">
                {courierName ?? "Courier not specified"}
              </p>
              {trackingNumber ? (
                <div className="inline-flex max-w-full items-center gap-1.5 text-xs font-normal text-muted">
                  <span className="truncate font-mono">{trackingNumber}</span>
                  <ErpCopyButton
                    value={trackingNumber}
                    ariaLabel="Copy tracking number"
                    title={`Copy ${trackingNumber}`}
                    className="cursor-pointer p-0.5 text-muted/80 hover:text-ink"
                    iconClassName="size-3"
                  />
                </div>
              ) : (
                <p className="text-xs font-normal text-[var(--tint-ink-amber)]">
                  Waybill / tracking pending
                </p>
              )}
            </div>
          ) : (
            "Tracking pending"
          )}
        </ErpDetailField>

        <SalesDetailBranchField
          branchName={order.branch_name}
          branchCode={order.branch_code}
          label="Dispatch Branch"
        />

        <ErpDetailField
          icon={CalendarClock}
          label="Dispatched At"
          muted={!dispatchTimestamp}
        >
          <div className="min-w-0">
            <span
              className={
                dispatchTimestamp
                  ? "font-mono text-[13px] font-medium tabular-nums text-ink"
                  : undefined
              }
            >
              {dispatchTimestamp
                ? formatDateTimeId(dispatchTimestamp)
                : "Not recorded"}
            </span>
            <p className="mt-0.5 text-xs font-normal text-muted">
              Dispatched by {dispatcherName}
            </p>
          </div>
        </ErpDetailField>

        <SalesDetailCustomerPicField
          picName={order.customer_pic_name}
          email={order.customer_email}
          phone={order.customer_phone}
        />

        <ErpDetailField
          icon={MapPin}
          label="Shipping Address"
          muted={!shippingAddress}
        >
          {shippingAddress ? (
            <span className="whitespace-pre-wrap leading-relaxed">
              {shippingAddress}
            </span>
          ) : (
            "Not specified"
          )}
        </ErpDetailField>
      </ErpDetailFieldGrid>
    </section>
  );
}
