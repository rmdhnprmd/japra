"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import Link from "next/link";
import { resolveSalesOrderBadgeTone } from "@/components/erp/sales/orders/salesOrderUtils";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpSegmentedControl,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { DeliveryOrderLogisticsFields } from "./DeliveryOrderLogisticsFields";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  DELIVERY_RESOLUTION_OPTIONS,
  type DeliveryResolutionMode,
} from "./useCreateDeliveryOrderForm";

interface DeliveryOrderLogisticsSectionProps {
  deliverableSos: SalesOrderDto[];
  selectedSoId: string;
  selectedSo: SalesOrderDto | null;
  deliverableLineCount: number;
  onSelectSo: (soId: string) => void;
  resolutionMode: DeliveryResolutionMode;
  onResolutionModeChange: (mode: DeliveryResolutionMode) => void;
  courier: string;
  onCourierChange: (value: string) => void;
  trackingNo: string;
  onTrackingNoChange: (value: string) => void;
  disabled?: boolean;
}

/**
 * "Sales Order & Logistics" section of the outbound Delivery Order create sheet.
 */
export function DeliveryOrderLogisticsSection({
  deliverableSos,
  selectedSoId,
  selectedSo,
  deliverableLineCount,
  onSelectSo,
  resolutionMode,
  onResolutionModeChange,
  courier,
  onCourierChange,
  trackingNo,
  onTrackingNoChange,
  disabled = false,
}: DeliveryOrderLogisticsSectionProps) {
  const customerName = selectedSo?.customer_name ?? "Customer";
  const branchLabel = selectedSo
    ? `${selectedSo.branch_code ? `${selectedSo.branch_code} — ` : ""}${
        selectedSo.branch_name ?? selectedSo.branch_id
      }`
    : "Matches the selected sales order's branch";

  return (
    <ErpSplitFormSection
      title="Sales Order & Logistics"
      description="Select a confirmed sales order, choose how stock shortfalls are handled, and enter shipping details."
    >
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <ErpFormField
          htmlFor="do-sales-order-id"
          label="Deliverable Sales Order"
          required
          className="sm:col-span-2"
          labelAction={
            <Link
              href="/sales/orders"
              className="text-[11px] font-medium text-accent hover:underline"
            >
              View Sales Orders →
            </Link>
          }
          hint={
            deliverableSos.length === 0 ? (
              <span className="text-warning-ink">
                No confirmed or partially delivered sales orders in this scope.{" "}
                <Link href="/sales/orders" className="font-medium text-accent hover:underline">
                  View Sales Orders →
                </Link>
              </span>
            ) : undefined
          }
        >
          <ErpSelect
            id="do-sales-order-id"
            name="sales_order_id"
            required
            noMargin
            disabled={disabled}
            value={selectedSoId}
            onChange={(e) => onSelectSo(e.target.value)}
            className={ERP_SPLIT_INPUT_CLASS}
          >
            <option value="">Select Confirmed / Partial Sales Order...</option>
            {deliverableSos.map((so) => (
              <option key={so.id} value={so.id}>
                {so.so_number} — {so.customer_name ?? "Customer"} ({so.branch_name ?? "Branch"} ·{" "}
                {so.status})
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        {selectedSo ? (
          <div className="sm:col-span-2 space-y-2 border-y border-line/70 bg-bg/35 px-4 py-3 text-xs">
            <div className="flex items-start gap-3">
              <ErpUserAvatar
                src={selectedSo.customer_avatar_data_url}
                name={customerName}
                size="md"
                className="mt-0.5"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="font-mono text-[11px] font-medium text-accent">
                      {selectedSo.so_number}
                    </span>
                    <span className="truncate font-semibold text-ink">{customerName}</span>
                  </div>
                  <ErpStatusBadge tone={resolveSalesOrderBadgeTone(selectedSo.status)}>
                    {selectedSo.status.replace(/_/g, " ")}
                  </ErpStatusBadge>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
                  {selectedSo.customer_pic_name ? (
                    <span>
                      PIC: <span className="font-medium text-ink">{selectedSo.customer_pic_name}</span>
                    </span>
                  ) : null}
                  <span>
                    Order Total{" "}
                    <span className="font-mono font-medium text-ink tabular-nums">
                      {formatIdr(selectedSo.total_amount)}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums">{deliverableLineCount} deliverable SKU</span>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        <div className="sm:col-span-2">
          <p id="do-branch-display-label" className="block text-xs font-medium text-ink">
            Dispatch Branch
          </p>
          <div
            id="do-branch-display"
            aria-labelledby="do-branch-display-label"
            className={cn(
              "mt-1.5 flex h-10 items-center rounded-lg border border-line bg-bg/70 px-3 text-[13px]",
              selectedSo ? "font-medium text-ink" : "font-normal text-muted",
            )}
          >
            {branchLabel}
          </div>
        </div>

        <ErpFormField
          htmlFor="do-resolution-mode"
          label="Stock Conflict / OOS Handling"
          required
          className="sm:col-span-2"
        >
          <ErpSegmentedControl
            id="do-resolution-mode"
            ariaLabel="Stock Conflict / OOS Handling"
            options={DELIVERY_RESOLUTION_OPTIONS}
            value={resolutionMode}
            onChange={onResolutionModeChange}
            disabled={disabled}
          />
        </ErpFormField>

        <DeliveryOrderLogisticsFields
          idPrefix="do"
          courier={courier}
          onCourierChange={onCourierChange}
          trackingNo={trackingNo}
          onTrackingNoChange={onTrackingNoChange}
          trackingHint="Optional — can be added later from Delivery Orders once the courier issues the waybill."
          disabled={disabled}
        />
      </div>
    </ErpSplitFormSection>
  );
}
