"use client";

import type { CustomerFormValues } from "@/components/erp/sales/customers/customerFormUtils";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface CustomerCreditTermsFieldsProps {
  idPrefix: string;
  values: Pick<CustomerFormValues, "termsDays" | "creditLimit">;
  onChange: (patch: Partial<CustomerFormValues>) => void;
  gridClassName?: string;
}

export function CustomerCreditTermsFields({
  idPrefix,
  values,
  onChange,
  gridClassName = "mt-4 grid gap-4 sm:grid-cols-2",
}: CustomerCreditTermsFieldsProps) {
  return (
    <div className={gridClassName}>
      <ErpFormField
        htmlFor={`${idPrefix}-terms`}
        label="Payment Terms (Days)"
        hint="0 days for COD/Cash, up to 365 days (defaults to NET 30)."
      >
        <ErpInput
          id={`${idPrefix}-terms`}
          name="payment_terms_days"
          type="number"
          min="0"
          max="365"
          value={values.termsDays}
          onChange={(e) => onChange({ termsDays: e.target.value })}
          mono
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-credit-limit`}
        label="Credit Limit (IDR)"
        hint="Maximum open AR balance allowed before credit-hold review."
      >
        <ErpInput
          id={`${idPrefix}-credit-limit`}
          name="credit_limit"
          type="number"
          min="0"
          step="100000"
          value={values.creditLimit}
          onChange={(e) => onChange({ creditLimit: e.target.value })}
          mono
        />
      </ErpFormField>
    </div>
  );
}
