"use client";

import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { SupplierFormValues } from "./SupplierProfileFields";

interface SupplierBankFieldsProps {
  mode: "create" | "edit";
  idPrefix: string;
  values: Pick<SupplierFormValues, "bankCode" | "bankAccount" | "bankHolder">;
  onChange: (patch: Partial<SupplierFormValues>) => void;
  gridClassName?: string;
}

export function SupplierBankFields({
  mode,
  idPrefix,
  values,
  onChange,
  gridClassName = "mt-3 grid gap-3 sm:grid-cols-3",
}: SupplierBankFieldsProps) {
  const isCreate = mode === "create";

  return (
    <div className={gridClassName}>
      <ErpFormField htmlFor={`${idPrefix}-bank-code`} label="Bank Code">
        <ErpInput
          id={`${idPrefix}-bank-code`}
          name="bank_code"
          type="text"
          maxLength={30}
          placeholder={isCreate ? "e.g., BCA / MANDIRI" : "e.g. BCA"}
          value={values.bankCode}
          onChange={(e) => onChange({ bankCode: e.target.value })}
          mono={isCreate}
          className={isCreate ? "uppercase" : undefined}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-bank-account`}
        label={isCreate ? "Bank Account Number" : "Account Number"}
      >
        <ErpInput
          id={`${idPrefix}-bank-account`}
          name="bank_account_number"
          type="text"
          maxLength={60}
          placeholder="Account number"
          value={values.bankAccount}
          onChange={(e) => onChange({ bankAccount: e.target.value })}
          mono={isCreate}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-bank-holder`}
        label={isCreate ? "Account Holder Name" : "Account Holder"}
      >
        <ErpInput
          id={`${idPrefix}-bank-holder`}
          name="bank_account_holder"
          type="text"
          maxLength={150}
          placeholder={isCreate ? "Account holder name" : "Holder name"}
          value={values.bankHolder}
          onChange={(e) => onChange({ bankHolder: e.target.value })}
        />
      </ErpFormField>
    </div>
  );
}
