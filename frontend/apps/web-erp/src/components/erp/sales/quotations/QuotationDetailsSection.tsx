"use client";

import type { CustomerDto } from "@japra/api-contract";
import { SalesCustomerField } from "@/components/erp/sales/shared/SalesCustomerField";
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

interface QuotationDetailsSectionProps {
  idPrefix: string;
  isAllBranchesScope: boolean;
  branches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  customers: CustomerDto[];
  customerId: string;
  selectedCustomer: CustomerDto | null;
  onCustomerChange: (customerId: string) => void;
  validUntil: string;
  onValidUntilChange: (value: string) => void;
}

export function QuotationDetailsSection({
  idPrefix,
  isAllBranchesScope,
  branches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  customers,
  customerId,
  selectedCustomer,
  onCustomerChange,
  validUntil,
  onValidUntilChange,
}: QuotationDetailsSectionProps) {
  return (
    <ErpSplitFormSection
      title="Customer & Validity"
      description="Select the issuing branch, validity date, and target customer."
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
          htmlFor={`${idPrefix}-valid-until`}
          label="Valid Until"
          required
        >
          <ErpInput
            id={`${idPrefix}-valid-until`}
            name="valid_until"
            type="date"
            required
            noMargin
            value={validUntil}
            onChange={(e) => onValidUntilChange(e.target.value)}
            className={ERP_SPLIT_INPUT_CLASS}
          />
        </ErpFormField>

        <SalesCustomerField
          idPrefix={idPrefix}
          variant="sheet"
          customers={customers}
          customerId={customerId}
          selectedCustomer={selectedCustomer}
          onCustomerChange={onCustomerChange}
        />
      </div>
    </ErpSplitFormSection>
  );
}
