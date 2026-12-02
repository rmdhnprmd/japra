"use client";

import type { PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { Building2 } from "lucide-react";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { ActiveModuleBranch, EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";
import { SupplierBillFormFields } from "./SupplierBillFormFields";

interface SupplierBillDetailsSectionProps {
  isAllBranchesScope: boolean;
  activeBranches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  dueDate: string;
  onDueDateChange: (value: string) => void;
  suppliers: SupplierDto[];
  supplierId: string;
  onSupplierChange: (supplierId: string) => void;
  linkableOrders: PurchaseOrderDto[];
  poId: string;
  selectedPo: PurchaseOrderDto | null;
  onPoChange: (poId: string) => void;
  onApplyPoLines: (po: PurchaseOrderDto) => void;
  vendorInvoiceNo: string;
  onVendorInvoiceNoChange: (value: string) => void;
  taxInvoiceNo: string;
  onTaxInvoiceNoChange: (value: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
}

export function SupplierBillDetailsSection({
  isAllBranchesScope,
  activeBranches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  dueDate,
  onDueDateChange,
  suppliers,
  supplierId,
  onSupplierChange,
  linkableOrders,
  poId,
  selectedPo,
  onPoChange,
  onApplyPoLines,
  vendorInvoiceNo,
  onVendorInvoiceNoChange,
  taxInvoiceNo,
  onTaxInvoiceNoChange,
  notes,
  onNotesChange,
}: SupplierBillDetailsSectionProps) {
  return (
    <ErpFormSectionCard
      icon={Building2}
      title="Vendor & Invoice Metadata"
      description="Specify the branch, supplier, optional PO reference, vendor invoice number, Tax Invoice (Faktur Pajak) number, and due date."
    >
      <SupplierBillFormFields
        mode="create"
        idPrefix="bill"
        gridClassName="mt-4 grid gap-4 sm:grid-cols-2"
        branchSlot={
          <ErpBranchScopeField
            id="bill-branch"
            isAllBranchesScope={isAllBranchesScope}
            effectiveBranchId={effectiveBranchId}
            effectiveBranch={effectiveBranch}
            activeBranches={activeBranches}
            onChange={onBranchChange}
          />
        }
        suppliers={suppliers}
        orders={linkableOrders}
        selectedPo={selectedPo}
        supplierId={supplierId}
        dueDate={dueDate}
        poId={poId}
        vendorInvoiceNo={vendorInvoiceNo}
        taxInvoiceNo={taxInvoiceNo}
        notes={notes}
        onSupplierChange={onSupplierChange}
        onDueDateChange={onDueDateChange}
        onPoChange={onPoChange}
        onApplyPoLines={onApplyPoLines}
        onVendorInvoiceNoChange={onVendorInvoiceNoChange}
        onTaxInvoiceNoChange={onTaxInvoiceNoChange}
        onNotesChange={onNotesChange}
      />
    </ErpFormSectionCard>
  );
}
