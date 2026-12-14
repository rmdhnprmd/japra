"use client";

import type {
  DebitNoteReturnType,
  GoodsReceivedNoteDto,
  SupplierBillDto,
  SupplierDto,
} from "@japra/api-contract";
import { PurchasingSupplierField } from "@/components/erp/purchasing/shared/PurchasingSupplierField";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";
import { DebitNoteReferenceFields } from "./DebitNoteReferenceFields";

interface DebitNoteDetailsSectionProps {
  idPrefix: string;
  isAllBranchesScope: boolean;
  branches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  suppliers: SupplierDto[];
  supplierId: string;
  selectedSupplier: SupplierDto | null;
  onSupplierChange: (supplierId: string) => void;
  returnType: DebitNoteReturnType;
  onReturnTypeChange: (value: DebitNoteReturnType) => void;
  bills: SupplierBillDto[];
  supplierBillId: string;
  selectedBill: SupplierBillDto | null;
  onBillChange: (billId: string) => void;
  onLoadBillLines: () => void;
  grns: GoodsReceivedNoteDto[];
  grnId: string;
  onGrnChange: (grnId: string) => void;
  reason: string;
  onReasonChange: (value: string) => void;
  disabled?: boolean;
}

const REASON_MAX_LENGTH = 255;

export function DebitNoteDetailsSection({
  idPrefix,
  isAllBranchesScope,
  branches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  suppliers,
  supplierId,
  selectedSupplier,
  onSupplierChange,
  returnType,
  onReturnTypeChange,
  bills,
  supplierBillId,
  selectedBill,
  onBillChange,
  onLoadBillLines,
  grns,
  grnId,
  onGrnChange,
  reason,
  onReasonChange,
  disabled = false,
}: DebitNoteDetailsSectionProps) {
  return (
    <ErpSplitFormSection
      title="Supplier, Return Type & References"
      description="Select the branch, supplier, return handling mode, optional Supplier Bill or GRN reference, and reason."
    >
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <ErpBranchScopeField
          id={`${idPrefix}-branch`}
          variant="sheet"
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveBranchId}
          effectiveBranch={effectiveBranch}
          activeBranches={branches}
          onChange={onBranchChange}
        />

        <ErpFormField
          htmlFor={`${idPrefix}-return-type`}
          label="Return Type"
          required
        >
          <ErpSelect
            id={`${idPrefix}-return-type`}
            name="return_type"
            required
            disabled={disabled}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
            value={returnType}
            onChange={(e) =>
              onReturnTypeChange(e.target.value as DebitNoteReturnType)
            }
          >
            <option value="PHYSICAL_RETURN">
              Physical Return (Warehouse Dispatch + AP Debit)
            </option>
            <option value="PRICE_ADJUSTMENT">
              Price Adjustment (AP / Supplier Credit Only)
            </option>
          </ErpSelect>
        </ErpFormField>

        <PurchasingSupplierField
          idPrefix={idPrefix}
          suppliers={suppliers}
          supplierId={supplierId}
          selectedSupplier={selectedSupplier}
          onSupplierChange={onSupplierChange}
          disabled={disabled}
          variant="sheet"
        />

        <DebitNoteReferenceFields
          idPrefix={idPrefix}
          returnType={returnType}
          bills={bills}
          supplierBillId={supplierBillId}
          selectedBill={selectedBill}
          onBillChange={onBillChange}
          onLoadBillLines={onLoadBillLines}
          grns={grns}
          grnId={grnId}
          onGrnChange={onGrnChange}
          disabled={disabled}
        />

        <ErpFormField
          htmlFor={`${idPrefix}-reason`}
          label="Return / Adjustment Reason"
          required
          className="sm:col-span-2"
          labelAction={
            <span
              className="font-mono text-[11px] text-muted tabular-nums"
              aria-live="polite"
            >
              {reason.length} / {REASON_MAX_LENGTH}
            </span>
          }
        >
          <ErpInput
            id={`${idPrefix}-reason`}
            name="reason"
            required
            maxLength={REASON_MAX_LENGTH}
            disabled={disabled}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder="e.g. Damaged shipment on delivery, wrong SKU, or agreed vendor rebate..."
          />
        </ErpFormField>
      </div>
    </ErpSplitFormSection>
  );
}
