"use client";

import type { CustomerFormValues } from "@/components/erp/sales/customers/customerFormUtils";
import { CustomerSheetFields } from "@/components/erp/sales/customers/CustomerSheetFields";
import type { UniqueCodeCheckState } from "@/components/erp/shared/hooks/useUniqueCodeCheck";

interface CustomerCreateSheetFormProps {
  values: CustomerFormValues;
  codeCheck?: UniqueCodeCheckState;
  disabled?: boolean;
  onChange: (patch: Partial<CustomerFormValues>) => void;
}

/**
 * Left form canvas for the Create Customer split-pane sheet.
 * Delegates to the shared CustomerSheetFields component in `create` mode.
 */
export function CustomerCreateSheetForm({
  values,
  codeCheck,
  disabled = false,
  onChange,
}: CustomerCreateSheetFormProps) {
  return (
    <CustomerSheetFields
      mode="create"
      values={values}
      codeCheck={codeCheck}
      disabled={disabled}
      onChange={onChange}
    />
  );
}
