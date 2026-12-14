"use client";

import type { CustomerDto } from "@japra/api-contract";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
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
import { formatIsoDateInTimezone } from "@/lib/workspace/formatters";
import { resolveScopeMeta } from "@/lib/workspace/nav/scopeMeta";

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
  const { context } = useWorkspaceContext();
  const scopeMeta = context ? resolveScopeMeta(context, effectiveBranchId) : null;
  const minValidUntil = formatIsoDateInTimezone(new Date(), scopeMeta?.timezone);
  const timezoneAbbr = scopeMeta?.timezoneAbbr ?? "WIB";
  const isPastValidUntil = Boolean(validUntil && validUntil < minValidUntil);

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
          error={
            isPastValidUntil
              ? `Validity date must be on or after ${minValidUntil} (${timezoneAbbr}).`
              : undefined
          }
          hint={`Must be today or later (${minValidUntil} ${timezoneAbbr}).`}
        >
          <ErpInput
            id={`${idPrefix}-valid-until`}
            name="valid_until"
            type="date"
            min={minValidUntil}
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
