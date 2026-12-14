"use client";

import type { PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { PurchasingSupplierField } from "@/components/erp/purchasing/shared/PurchasingSupplierField";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";
import { SupplierBillAttachmentField } from "./SupplierBillAttachmentField";
import { SupplierBillPoAndInvoiceFields } from "./SupplierBillPoAndInvoiceFields";

interface SupplierBillDetailsSectionProps {
  idPrefix?: string;
  isAllBranchesScope: boolean;
  activeBranches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  dueDate: string;
  onDueDateChange: (value: string) => void;
  suppliers: SupplierDto[];
  supplierId: string;
  selectedSupplier: SupplierDto | null;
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
  attachmentFile?: File | null;
  onAttachmentFileChange?: (file: File | null) => void;
  disabled?: boolean;
}

/**
 * "Vendor & Invoice Details" section of the Supplier Bill create sheet.
 */
export function SupplierBillDetailsSection({
  idPrefix = "create-bill",
  isAllBranchesScope,
  activeBranches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  dueDate,
  onDueDateChange,
  suppliers,
  supplierId,
  selectedSupplier,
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
  attachmentFile = null,
  onAttachmentFileChange,
  disabled = false,
}: SupplierBillDetailsSectionProps) {
  return (
    <ErpSplitFormSection
      title="Vendor & Invoice Details"
      description="Choose the branch, due date, supplier, optional Purchase Order reference, and vendor invoice numbers."
    >
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <ErpBranchScopeField
          id={`${idPrefix}-branch`}
          variant="sheet"
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveBranchId}
          effectiveBranch={effectiveBranch}
          activeBranches={activeBranches}
          onChange={onBranchChange}
        />

        <ErpFormField
          htmlFor={`${idPrefix}-due-date`}
          label="Due Date"
          required
          hint="Defaults from the supplier's NET payment terms."
        >
          <ErpInput
            id={`${idPrefix}-due-date`}
            name="due_date"
            type="date"
            mono
            required
            noMargin
            disabled={disabled}
            value={dueDate}
            onChange={(e) => onDueDateChange(e.target.value)}
            className={`${ERP_SPLIT_INPUT_CLASS} tabular-nums`}
          />
        </ErpFormField>

        <PurchasingSupplierField
          idPrefix={idPrefix}
          variant="sheet"
          suppliers={suppliers}
          supplierId={supplierId}
          selectedSupplier={selectedSupplier}
          onSupplierChange={onSupplierChange}
          disabled={disabled}
        />

        <SupplierBillPoAndInvoiceFields
          idPrefix={idPrefix}
          linkableOrders={linkableOrders}
          poId={poId}
          selectedPo={selectedPo}
          vendorInvoiceNo={vendorInvoiceNo}
          onVendorInvoiceNoChange={onVendorInvoiceNoChange}
          taxInvoiceNo={taxInvoiceNo}
          onTaxInvoiceNoChange={onTaxInvoiceNoChange}
          onPoChange={onPoChange}
          onApplyPoLines={onApplyPoLines}
          disabled={disabled}
        />

        {onAttachmentFileChange ? (
          <SupplierBillAttachmentField
            idPrefix={idPrefix}
            file={attachmentFile}
            onChange={onAttachmentFileChange}
            disabled={disabled}
          />
        ) : null}
      </div>
    </ErpSplitFormSection>
  );
}
