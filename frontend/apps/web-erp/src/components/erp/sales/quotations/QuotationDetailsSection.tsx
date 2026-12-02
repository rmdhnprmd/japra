"use client";

import type { CustomerDto } from "@japra/api-contract";
import { SalesDocumentDetailsCard } from "@/components/erp/sales/shared/SalesDocumentDetailsCard";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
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
  notes: string;
  onNotesChange: (value: string) => void;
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
  notes,
  onNotesChange,
}: QuotationDetailsSectionProps) {
  return (
    <SalesDocumentDetailsCard
      idPrefix={idPrefix}
      heading="Customer & Validity Details"
      subheading="Select the issuing branch, customer, validity date, and quotation terms."
      isAllBranchesScope={isAllBranchesScope}
      branches={branches}
      effectiveBranchId={effectiveBranchId}
      effectiveBranch={effectiveBranch}
      onBranchChange={onBranchChange}
      customers={customers}
      customerId={customerId}
      selectedCustomer={selectedCustomer}
      onCustomerChange={onCustomerChange}
      notesLabel="Notes / Quotation Terms"
      notesPlaceholder="e.g., Price includes Jakarta delivery; valid for 7 days from issue date."
      notes={notes}
      onNotesChange={onNotesChange}
      topRightField={
        <ErpFormField htmlFor={`${idPrefix}-valid-until`} label="Valid Until" required>
          <ErpInput
            id={`${idPrefix}-valid-until`}
            name="valid_until"
            type="date"
            required
            value={validUntil}
            onChange={(e) => onValidUntilChange(e.target.value)}
          />
        </ErpFormField>
      }
    />
  );
}
