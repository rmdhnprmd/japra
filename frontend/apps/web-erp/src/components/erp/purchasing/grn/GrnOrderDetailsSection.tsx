"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import Link from "next/link";
import { resolvePurchaseOrderBadgeTone } from "@/components/erp/purchasing/orders/purchaseOrdersWorkspaceUtils";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface GrnOrderDetailsSectionProps {
  receivableOrders: PurchaseOrderDto[];
  selectedPoId: string;
  selectedPo: PurchaseOrderDto | null;
  onSelectPo: (poId: string) => void;
  deliveryNo: string;
  onDeliveryNoChange: (value: string) => void;
  disabled?: boolean;
}

/**
 * "Purchase Order & Delivery Note" section of the GRN create sheet.
 */
export function GrnOrderDetailsSection({
  receivableOrders,
  selectedPoId,
  selectedPo,
  onSelectPo,
  deliveryNo,
  onDeliveryNoChange,
  disabled = false,
}: GrnOrderDetailsSectionProps) {
  const supplierName = selectedPo?.supplier_name ?? "Supplier";
  const branchLabel = selectedPo
    ? `${selectedPo.branch_code ? `${selectedPo.branch_code} — ` : ""}${
        selectedPo.branch_name ?? selectedPo.branch_id
      }`
    : "Matches the selected PO's branch";

  return (
    <ErpSplitFormSection
      title="Purchase Order & Delivery Note"
      description="Select an approved purchase order and enter the vendor delivery note reference."
    >
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <ErpFormField
          htmlFor="grn-purchase-order-id"
          label="Approved Purchase Order"
          required
          className="sm:col-span-2"
          labelAction={
            <Link
              href="/purchasing/orders"
              className="text-[11px] font-medium text-accent hover:underline"
            >
              View Purchase Orders →
            </Link>
          }
          hint={
            receivableOrders.length === 0 ? (
              <span className="text-warning-ink">
                No approved or partially received purchase orders found.{" "}
                <Link href="/purchasing/orders" className="font-medium text-accent hover:underline">
                  View Purchase Orders →
                </Link>
              </span>
            ) : undefined
          }
        >
          <ErpSelect
            id="grn-purchase-order-id"
            name="purchase_order_id"
            required
            noMargin
            disabled={disabled}
            value={selectedPoId}
            onChange={(e) => onSelectPo(e.target.value)}
            className={ERP_SPLIT_INPUT_CLASS}
          >
            <option value="">Select approved PO...</option>
            {receivableOrders.map((po) => (
              <option key={po.id} value={po.id}>
                {po.po_number} — {po.supplier_name ?? "Supplier"} ({po.branch_name ?? "Branch"} ·{" "}
                {po.status})
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        {selectedPo ? (
          <div className="sm:col-span-2 space-y-2 border-y border-line/70 bg-bg/35 px-4 py-3 text-xs">
            <div className="flex items-start gap-3">
              <ErpUserAvatar
                src={selectedPo.supplier_avatar_data_url}
                name={supplierName}
                size="md"
                className="mt-0.5"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="font-mono text-[11px] font-medium text-accent">
                      {selectedPo.po_number}
                    </span>
                    <span className="truncate font-semibold text-ink">{supplierName}</span>
                  </div>
                  <ErpStatusBadge tone={resolvePurchaseOrderBadgeTone(selectedPo.status)}>
                    {selectedPo.status.replace(/_/g, " ")}
                  </ErpStatusBadge>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
                  <span>
                    Order Total{" "}
                    <span className="font-mono font-medium text-ink tabular-nums">
                      {formatIdr(selectedPo.total_amount)}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums">{selectedPo.lines.length} SKU</span>
                  {selectedPo.expected_delivery_date ? (
                    <span>
                      Expected{" "}
                      <span className="font-mono text-ink">
                        {selectedPo.expected_delivery_date}
                      </span>
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        <div>
          <p id="grn-branch-display-label" className="block text-xs font-medium text-ink">
            Receiving Branch
          </p>
          <div
            id="grn-branch-display"
            aria-labelledby="grn-branch-display-label"
            className={cn(
              "mt-1.5 flex h-10 items-center rounded-lg border border-line bg-bg/70 px-3 text-[13px]",
              selectedPo ? "font-medium text-ink" : "font-normal text-muted",
            )}
          >
            {branchLabel}
          </div>
        </div>

        <ErpFormField htmlFor="grn-vendor-delivery-no" label="Vendor Delivery Note No.">
          <ErpInput
            id="grn-vendor-delivery-no"
            name="vendor_delivery_no"
            noMargin
            disabled={disabled}
            placeholder="e.g., DN-2026-0041"
            value={deliveryNo}
            onChange={(e) => onDeliveryNoChange(e.target.value)}
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>
      </div>
    </ErpSplitFormSection>
  );
}
