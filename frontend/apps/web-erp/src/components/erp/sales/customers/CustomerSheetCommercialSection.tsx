"use client";

import { formatIdr } from "@japra/shared";
import { ShieldCheck } from "lucide-react";
import type { CustomerFormValues } from "@/components/erp/sales/customers/customerFormUtils";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpAffixedInput,
  ErpFormField,
  ErpPaymentTermsField,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

interface CustomerSheetCommercialSectionProps {
  isEdit: boolean;
  values: CustomerFormValues;
  disabled: boolean;
  onChange: (patch: Partial<CustomerFormValues>) => void;
  idPrefix: string;
  currentCreditLimit?: number | null;
  sectionClassName?: string;
}

export function CustomerSheetCommercialSection({
  isEdit,
  values,
  disabled,
  onChange,
  idPrefix,
  currentCreditLimit,
  sectionClassName,
}: CustomerSheetCommercialSectionProps) {
  return (
    <ErpSplitFormSection
      title={isEdit ? "Commercial Terms" : "Commercial Terms & Credit Exposure"}
      description={
        isEdit
          ? "Default invoice settlement window for new sales orders and invoices."
          : "Default invoice settlement window and initial B2B AR credit ceiling."
      }
      className={sectionClassName}
    >
      {isEdit ? (
        <div className="space-y-5">
          <ErpPaymentTermsField
            id={`${idPrefix}-terms`}
            value={values.termsDays}
            disabled={disabled}
            onChange={(next) => onChange({ termsDays: next })}
          />

          {currentCreditLimit !== undefined ? (
            <ErpGovernanceNote
              icon={ShieldCheck}
              tone="accent"
              title="Credit Limit Governance"
              className="border-t border-line pt-4 sm:items-center"
              aside={
                <>
                  <p className="text-[11px] text-muted">Current Limit</p>
                  <p className="font-mono text-sm font-semibold tabular-nums text-ink">
                    {formatIdr(currentCreditLimit ?? 0)}
                  </p>
                </>
              }
            >
              Adjustments to the credit ceiling route through Propose Limit and
              the Approval Inbox.
            </ErpGovernanceNote>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
          <ErpPaymentTermsField
            id={`${idPrefix}-terms`}
            value={values.termsDays}
            disabled={disabled}
            onChange={(next) => onChange({ termsDays: next })}
          />

          <ErpFormField
            htmlFor={`${idPrefix}-credit-limit`}
            label="Initial Credit Limit"
            hint="Maximum open AR balance allowed before credit-hold review."
          >
            <ErpAffixedInput
              id={`${idPrefix}-credit-limit`}
              name="credit_limit"
              type="number"
              min="0"
              step="100000"
              disabled={disabled}
              value={values.creditLimit}
              onChange={(e) => onChange({ creditLimit: e.target.value })}
              prefix="Rp"
              containerClassName="mt-1.5 h-10 gap-2 bg-surface border-line-strong/80 px-3 shadow-2xs"
              inputClassName="text-[13px]"
            />
          </ErpFormField>
        </div>
      )}
    </ErpSplitFormSection>
  );
}
