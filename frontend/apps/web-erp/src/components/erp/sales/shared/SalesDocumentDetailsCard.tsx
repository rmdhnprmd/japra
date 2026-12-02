"use client";

import type { CustomerDto } from "@japra/api-contract";
import { Building2 } from "lucide-react";
import type { ReactNode } from "react";
import { SalesCustomerField } from "@/components/erp/sales/shared/SalesCustomerField";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpFormSectionCard,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";

interface SalesDocumentDetailsCardProps {
  idPrefix: string;
  heading: string;
  subheading: string;
  isAllBranchesScope: boolean;
  branches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  topRightField?: ReactNode;
  customers: CustomerDto[];
  customerId: string;
  selectedCustomer: CustomerDto | null;
  onCustomerChange: (customerId: string) => void;
  creditCheckTotal?: number;
  extraFields?: ReactNode;
  notesLabel: string;
  notesPlaceholder: string;
  notes: string;
  onNotesChange: (value: string) => void;
}

/**
 * Shared details card for B2B Sales document creation forms containing
 * branch scope, custom header slot, customer lookup, extra toggles, and notes.
 */
export function SalesDocumentDetailsCard({
  idPrefix,
  heading,
  subheading,
  isAllBranchesScope,
  branches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  topRightField,
  customers,
  customerId,
  selectedCustomer,
  onCustomerChange,
  creditCheckTotal,
  extraFields,
  notesLabel,
  notesPlaceholder,
  notes,
  onNotesChange,
}: SalesDocumentDetailsCardProps) {
  return (
    <ErpFormSectionCard icon={Building2} title={heading} description={subheading}>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <ErpBranchScopeField
          id={`${idPrefix}-branch`}
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveBranchId}
          effectiveBranch={effectiveBranch}
          activeBranches={branches}
          onChange={onBranchChange}
        />

        {topRightField}

        <SalesCustomerField
          idPrefix={idPrefix}
          customers={customers}
          customerId={customerId}
          selectedCustomer={selectedCustomer}
          onCustomerChange={onCustomerChange}
          creditCheckTotal={creditCheckTotal}
        />

        {extraFields}

        <ErpFormField
          htmlFor={`${idPrefix}-notes`}
          label={notesLabel}
          className="sm:col-span-2"
        >
          <ErpTextarea
            id={`${idPrefix}-notes`}
            name="notes"
            rows={2}
            maxLength={1000}
            placeholder={notesPlaceholder}
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
          />
        </ErpFormField>
      </div>
    </ErpFormSectionCard>
  );
}
