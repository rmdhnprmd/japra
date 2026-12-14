"use client";

import type { SupplierFormValues } from "@/components/erp/purchasing/suppliers/supplierFormUtils";
import { SupplierSheetFields } from "@/components/erp/purchasing/suppliers/SupplierSheetFields";
import type { UniqueCodeCheckState } from "@/components/erp/shared/hooks/useUniqueCodeCheck";

interface SupplierCreateSheetFormProps {
  values: SupplierFormValues;
  codeCheck?: UniqueCodeCheckState;
  disabled?: boolean;
  onChange: (patch: Partial<SupplierFormValues>) => void;
}

/**
 * Left form canvas for the Create Supplier split-pane sheet.
 * Delegates to the shared SupplierSheetFields component in `create` mode.
 */
export function SupplierCreateSheetForm({
  values,
  codeCheck,
  disabled = false,
  onChange,
}: SupplierCreateSheetFormProps) {
  return (
    <SupplierSheetFields
      mode="create"
      values={values}
      codeCheck={codeCheck}
      disabled={disabled}
      onChange={onChange}
    />
  );
}
