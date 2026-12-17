"use client";

import type { CustomerGroupDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import type { CustomerFormValues } from "@/components/erp/sales/customers/customerFormUtils";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpAffixedInput,
  ErpFormField,
  ErpPaymentTermsField,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { fetchCustomerGroups } from "@/lib/workspace/workspaceClient";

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
  const [groups, setGroups] = useState<CustomerGroupDto[]>([]);

  useEffect(() => {
    let active = true;
    void fetchCustomerGroups({ active_only: true }).then((res) => {
      if (active && res.ok && res.data) {
        setGroups(res.data.data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const groupSelect = (
    <ErpFormField
      htmlFor={`${idPrefix}-group`}
      label="Customer Group (Price Tier)"
      hint="Determines group-level price lists and default segment discount."
    >
      <ErpSelect
        id={`${idPrefix}-group`}
        name="customer_group_id"
        disabled={disabled}
        value={values.customerGroupId}
        onChange={(e) => onChange({ customerGroupId: e.target.value })}
      >
        <option value="">No Group (Standard Pricing)</option>
        {groups.map((g) => (
          <option key={g.id} value={g.id}>
            {g.code} — {g.name}
            {g.default_discount_percent > 0 ? ` (${g.default_discount_percent}% off)` : ""}
          </option>
        ))}
      </ErpSelect>
    </ErpFormField>
  );

  return (
    <ErpSplitFormSection
      title={isEdit ? "Commercial Terms" : "Commercial Terms & Credit Exposure"}
      description={
        isEdit
          ? "Default invoice settlement window and customer pricing group."
          : "Default invoice settlement window, pricing group, and initial B2B AR credit ceiling."
      }
      className={sectionClassName}
    >
      {isEdit ? (
        <div className="space-y-5">
          <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
            <ErpPaymentTermsField
              id={`${idPrefix}-terms`}
              value={values.termsDays}
              disabled={disabled}
              onChange={(next) => onChange({ termsDays: next })}
            />
            {groupSelect}
          </div>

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

          {groupSelect}

          <ErpFormField
            htmlFor={`${idPrefix}-credit-limit`}
            label="Initial Credit Limit"
            hint="Maximum open AR balance allowed before credit-hold review."
            className="sm:col-span-2"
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
