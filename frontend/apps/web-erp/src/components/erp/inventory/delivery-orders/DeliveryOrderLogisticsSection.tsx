"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import { Truck } from "lucide-react";
import Link from "next/link";
import {
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { DeliveryResolutionMode } from "./useCreateDeliveryOrderForm";

interface DeliveryOrderLogisticsSectionProps {
  deliverableSos: SalesOrderDto[];
  selectedSoId: string;
  selectedSo: SalesOrderDto | null;
  onSelectSo: (soId: string) => void;
  resolutionMode: DeliveryResolutionMode;
  onResolutionModeChange: (mode: DeliveryResolutionMode) => void;
  courier: string;
  onCourierChange: (value: string) => void;
  trackingNo: string;
  onTrackingNoChange: (value: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
}

export function DeliveryOrderLogisticsSection({
  deliverableSos,
  selectedSoId,
  selectedSo,
  onSelectSo,
  resolutionMode,
  onResolutionModeChange,
  courier,
  onCourierChange,
  trackingNo,
  onTrackingNoChange,
  notes,
  onNotesChange,
}: DeliveryOrderLogisticsSectionProps) {
  return (
    <ErpFormSectionCard
      icon={Truck}
      title="Sales Order & Logistics"
      description="Select an active sales order, choose an out-of-stock (OOS) handling mode, and enter shipping details."
    >
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <ErpFormField
          htmlFor="do-sales-order-id"
          label="Deliverable Sales Order"
          required
          className="sm:col-span-2"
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
            value={selectedSoId}
            onChange={(e) => onSelectSo(e.target.value)}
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

        <div>
          <p id="do-branch-display-label" className="block text-xs font-medium text-ink">
            Dispatch Branch
          </p>
          <div
            id="do-branch-display"
            aria-labelledby="do-branch-display-label"
            className="mt-1 flex min-h-9 items-center rounded-lg border border-line bg-bg/70 px-3 py-2 text-xs font-medium text-ink"
          >
            {selectedSo
              ? (selectedSo.branch_name ?? selectedSo.branch_id)
              : "Matches the selected sales order's branch"}
          </div>
        </div>

        <ErpFormField
          htmlFor="do-resolution-mode"
          label="Stock Conflict / OOS Handling"
          required
        >
          <ErpSelect
            id="do-resolution-mode"
            name="resolution_mode"
            value={resolutionMode}
            onChange={(e) => onResolutionModeChange(e.target.value as DeliveryResolutionMode)}
          >
            <option value="NORMAL">Normal Full Dispatch</option>
            <option value="PARTIAL_DELIVERY">Partial Delivery (OOS Split)</option>
            <option value="HOLD_ORDER">Hold Order (On Backorder)</option>
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="do-courier-name" label="Courier / Fleet">
          <ErpInput
            id="do-courier-name"
            name="courier_name"
            type="text"
            autoComplete="off"
            maxLength={100}
            placeholder="e.g., JNE Cargo / Internal Fleet"
            value={courier}
            onChange={(e) => onCourierChange(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="do-tracking-number" label="Tracking / Waybill Number">
          <ErpInput
            id="do-tracking-number"
            name="tracking_number"
            type="text"
            autoComplete="off"
            maxLength={120}
            placeholder="e.g., JNE-88901234"
            value={trackingNo}
            onChange={(e) => onTrackingNoChange(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="do-notes" label="Dispatch Notes" className="sm:col-span-2">
          <ErpTextarea
            id="do-notes"
            name="notes"
            autoComplete="off"
            rows={2}
            maxLength={1000}
            placeholder="Warehouse shipping notes, courier instructions, or partial/hold reason..."
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
          />
        </ErpFormField>
      </div>
    </ErpFormSectionCard>
  );
}
