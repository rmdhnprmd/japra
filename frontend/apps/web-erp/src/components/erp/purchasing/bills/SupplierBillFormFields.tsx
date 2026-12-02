"use client";

import type { PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import type { ReactNode } from "react";
import { SupplierBillMetadataFields } from "@/components/erp/purchasing/bills/SupplierBillMetadataFields";
import {
  SupplierBillReferenceFields,
  type ArchivedOptionFallback,
} from "@/components/erp/purchasing/bills/SupplierBillReferenceFields";

interface SupplierBillFormFieldsProps {
  mode: "create" | "edit";
  idPrefix: string;
  suppliers: SupplierDto[];
  orders: PurchaseOrderDto[];
  selectedPo: PurchaseOrderDto | null;
  supplierId: string;
  dueDate: string;
  poId: string;
  vendorInvoiceNo: string;
  taxInvoiceNo: string;
  notes: string;
  onSupplierChange: (value: string) => void;
  onDueDateChange: (value: string) => void;
  onPoChange: (value: string) => void;
  onApplyPoLines: (po: PurchaseOrderDto) => void;
  onVendorInvoiceNoChange: (value: string) => void;
  onTaxInvoiceNoChange: (value: string) => void;
  onNotesChange: (value: string) => void;
  branchSlot?: ReactNode;
  archivedSupplierFallback?: ArchivedOptionFallback | null;
  archivedPoFallback?: ArchivedOptionFallback | null;
  gridClassName?: string;
}

/**
 * Shared vendor and invoice metadata fields for creating and editing Supplier Bills.
 */
export function SupplierBillFormFields({
  mode,
  idPrefix,
  suppliers,
  orders,
  selectedPo,
  supplierId,
  dueDate,
  poId,
  vendorInvoiceNo,
  taxInvoiceNo,
  notes,
  onSupplierChange,
  onDueDateChange,
  onPoChange,
  onApplyPoLines,
  onVendorInvoiceNoChange,
  onTaxInvoiceNoChange,
  onNotesChange,
  branchSlot,
  archivedSupplierFallback,
  archivedPoFallback,
  gridClassName = "grid gap-3 sm:grid-cols-2",
}: SupplierBillFormFieldsProps) {
  const isCreate = mode === "create";

  return (
    <div className={gridClassName}>
      <SupplierBillReferenceFields
        isCreate={isCreate}
        idPrefix={idPrefix}
        suppliers={suppliers}
        orders={orders}
        selectedPo={selectedPo}
        supplierId={supplierId}
        dueDate={dueDate}
        poId={poId}
        onSupplierChange={onSupplierChange}
        onDueDateChange={onDueDateChange}
        onPoChange={onPoChange}
        onApplyPoLines={onApplyPoLines}
        branchSlot={branchSlot}
        archivedSupplierFallback={archivedSupplierFallback}
        archivedPoFallback={archivedPoFallback}
      />
      <SupplierBillMetadataFields
        isCreate={isCreate}
        idPrefix={idPrefix}
        vendorInvoiceNo={vendorInvoiceNo}
        taxInvoiceNo={taxInvoiceNo}
        notes={notes}
        onVendorInvoiceNoChange={onVendorInvoiceNoChange}
        onTaxInvoiceNoChange={onTaxInvoiceNoChange}
        onNotesChange={onNotesChange}
      />
    </div>
  );
}
