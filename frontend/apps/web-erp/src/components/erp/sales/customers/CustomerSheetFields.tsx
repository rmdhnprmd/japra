"use client";

import type { CustomerFormValues } from "@/components/erp/sales/customers/customerFormUtils";
import { CustomerSheetBillingSection } from "@/components/erp/sales/customers/CustomerSheetBillingSection";
import { CustomerSheetCommercialSection } from "@/components/erp/sales/customers/CustomerSheetCommercialSection";
import { CustomerSheetIdentitySection } from "@/components/erp/sales/customers/CustomerSheetIdentitySection";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import type { UniqueCodeCheckState } from "@/components/erp/shared/hooks/useUniqueCodeCheck";

interface CustomerSheetFieldsProps {
  mode: "create" | "edit";
  values: CustomerFormValues;
  disabled?: boolean;
  onChange: (patch: Partial<CustomerFormValues>) => void;
  /** Prefix for input IDs to avoid collisions when mounted alongside another form. */
  idPrefix?: string;
  avatarFallbackName?: string;
  /** Real-time code uniqueness state (used in `create` mode). */
  codeCheck?: UniqueCodeCheckState;
  /** Current credit limit shown in the read-only governance strip (`edit` mode). */
  currentCreditLimit?: number | null;
  canvasClassName?: string;
  sectionClassName?: string;
}

/**
 * Shared Quiet Luxury form sections for both Create Customer (`/sales/customers/create`)
 * and Edit Customer (`CustomerEditModal`). Keeps identity, billing/tax, and commercial
 * terms fields in sync across both flows.
 */
export function CustomerSheetFields({
  mode,
  values,
  disabled = false,
  onChange,
  idPrefix = mode === "edit" ? "edit-customer" : "customer",
  avatarFallbackName,
  codeCheck,
  currentCreditLimit,
  canvasClassName,
  sectionClassName,
}: CustomerSheetFieldsProps) {
  return (
    <ErpSplitFormCanvas className={canvasClassName}>
      <CustomerSheetIdentitySection
        mode={mode}
        values={values}
        disabled={disabled}
        onChange={onChange}
        idPrefix={idPrefix}
        avatarFallbackName={avatarFallbackName}
        codeCheck={codeCheck}
        sectionClassName={sectionClassName}
      />

      <CustomerSheetBillingSection
        values={values}
        disabled={disabled}
        onChange={onChange}
        idPrefix={idPrefix}
        sectionClassName={sectionClassName}
      />

      <CustomerSheetCommercialSection
        isEdit={mode === "edit"}
        values={values}
        disabled={disabled}
        onChange={onChange}
        idPrefix={idPrefix}
        currentCreditLimit={currentCreditLimit}
        sectionClassName={sectionClassName}
      />
    </ErpSplitFormCanvas>
  );
}
