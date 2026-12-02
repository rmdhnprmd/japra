"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { Building2 } from "lucide-react";
import Link from "next/link";
import {
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface GrnOrderDetailsSectionProps {
  receivableOrders: PurchaseOrderDto[];
  selectedPoId: string;
  selectedPo: PurchaseOrderDto | null;
  onSelectPo: (poId: string) => void;
  deliveryNo: string;
  onDeliveryNoChange: (value: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
}

export function GrnOrderDetailsSection({
  receivableOrders,
  selectedPoId,
  selectedPo,
  onSelectPo,
  deliveryNo,
  onDeliveryNoChange,
  notes,
  onNotesChange,
}: GrnOrderDetailsSectionProps) {
  return (
    <ErpFormSectionCard
      icon={Building2}
      title="Purchase Order & Delivery Note"
      description="Select an approved PO, enter the vendor delivery note number, and add warehouse notes."
    >
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <ErpFormField
          htmlFor="grn-purchase-order-id"
          label="Approved Purchase Order"
          required
          className="sm:col-span-2"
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
            value={selectedPoId}
            onChange={(e) => onSelectPo(e.target.value)}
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

        <div>
          <p id="grn-branch-display-label" className="block text-xs font-medium text-ink">
            Receiving Branch
          </p>
          <div
            id="grn-branch-display"
            aria-labelledby="grn-branch-display-label"
            className="mt-1 flex min-h-9 items-center rounded-lg border border-line bg-bg/70 px-3 py-2 text-xs font-medium text-ink"
          >
            {selectedPo
              ? `${selectedPo.branch_code ? `${selectedPo.branch_code} — ` : ""}${
                  selectedPo.branch_name ?? selectedPo.branch_id
                }`
              : "Matches the selected PO's branch"}
          </div>
        </div>

        <ErpFormField htmlFor="grn-vendor-delivery-no" label="Vendor Delivery Note No.">
          <ErpInput
            id="grn-vendor-delivery-no"
            name="vendor_delivery_no"
            placeholder="e.g., DN-2026-0041"
            value={deliveryNo}
            onChange={(e) => onDeliveryNoChange(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="grn-notes" label="Warehouse Receiving Notes" className="sm:col-span-2">
          <ErpTextarea
            id="grn-notes"
            name="notes"
            rows={2}
            maxLength={500}
            placeholder="Delivery condition notes, carrier plate number, or partial receipt remarks..."
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
          />
        </ErpFormField>
      </div>
    </ErpFormSectionCard>
  );
}
