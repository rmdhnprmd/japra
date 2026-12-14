"use client";

import type { SupplierDto } from "@japra/api-contract";
import { PurchasingSupplierField } from "@/components/erp/purchasing/shared/PurchasingSupplierField";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";

interface PurchaseOrderDetailsSectionProps {
  idPrefix: string;
  isAllBranchesScope: boolean;
  activeBranches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  deliveryDate: string;
  onDeliveryDateChange: (value: string) => void;
  suppliers: SupplierDto[];
  supplierId: string;
  selectedSupplier: SupplierDto | null;
  onSupplierChange: (supplierId: string) => void;
  disabled?: boolean;
}

/**
 * "Supplier & Delivery" section of the Purchase Order create sheet.
 */
export function PurchaseOrderDetailsSection({
  idPrefix,
  isAllBranchesScope,
  activeBranches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  deliveryDate,
  onDeliveryDateChange,
  suppliers,
  supplierId,
  selectedSupplier,
  onSupplierChange,
  disabled = false,
}: PurchaseOrderDetailsSectionProps) {
  return (
    <ErpSplitFormSection
      title="Supplier & Delivery"
      description="Choose the receiving branch, expected delivery date, and vendor."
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

        <ErpFormField htmlFor={`${idPrefix}-delivery-date`} label="Expected Delivery Date">
          <ErpInput
            id={`${idPrefix}-delivery-date`}
            name="expected_delivery_date"
            type="date"
            noMargin
            disabled={disabled}
            value={deliveryDate}
            onChange={(e) => onDeliveryDateChange(e.target.value)}
            className={ERP_SPLIT_INPUT_CLASS}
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
      </div>
    </ErpSplitFormSection>
  );
}
