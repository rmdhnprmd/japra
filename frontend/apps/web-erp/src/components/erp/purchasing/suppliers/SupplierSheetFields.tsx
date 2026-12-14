"use client";

import type { SupplierDto } from "@japra/api-contract";
import { SupplierSheetBankSection } from "@/components/erp/purchasing/suppliers/SupplierSheetBankSection";
import { SupplierSheetContactSection } from "@/components/erp/purchasing/suppliers/SupplierSheetContactSection";
import { SupplierSheetIdentitySection } from "@/components/erp/purchasing/suppliers/SupplierSheetIdentitySection";
import type { SupplierFormValues } from "@/components/erp/purchasing/suppliers/supplierFormUtils";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import type { UniqueCodeCheckState } from "@/components/erp/shared/hooks/useUniqueCodeCheck";

export interface SupplierSheetFieldsProps {
  mode: "create" | "edit";
  values: SupplierFormValues;
  disabled?: boolean;
  onChange: (patch: Partial<SupplierFormValues>) => void;
  /** Prefix for input IDs to avoid collisions when mounted alongside another form. */
  idPrefix?: string;
  avatarFallbackName?: string;
  /** Real-time code uniqueness state (used in `create` mode). */
  codeCheck?: UniqueCodeCheckState;
  /** Whether the supplier already has a registered bank account (`edit` mode). */
  existingHasBank?: boolean;
  /** Pending SoD bank-change workflow status (`edit` mode). */
  pendingBankStatus?: SupplierDto["bank_change_status"];
  /** Queued bank-change payload waiting for Approval Inbox (`edit` mode). */
  pendingBankPayload?: SupplierDto["pending_bank_payload"];
  /** Whether bank fields differ from the saved supplier record (`edit` mode). */
  bankModified?: boolean;
  canvasClassName?: string;
  sectionClassName?: string;
}

/** Shared props for each SupplierSheetFields section (defaults resolved by the parent). */
export interface SupplierSheetSectionProps {
  values: SupplierFormValues;
  disabled: boolean;
  onChange: (patch: Partial<SupplierFormValues>) => void;
  idPrefix: string;
  sectionClassName?: string;
}

/**
 * Shared Quiet Luxury form sections for both Create Supplier (`/purchasing/suppliers/create`)
 * and Edit Supplier (`SupplierEditModal`). Keeps identity, contact/tax, commercial terms,
 * and SoD-governed disbursement bank fields aligned across both flows.
 */
export function SupplierSheetFields({
  mode,
  values,
  disabled = false,
  onChange,
  idPrefix = mode === "edit" ? "edit-supplier" : "supplier",
  avatarFallbackName,
  codeCheck,
  existingHasBank = false,
  pendingBankStatus,
  pendingBankPayload,
  bankModified = false,
  canvasClassName,
  sectionClassName,
}: SupplierSheetFieldsProps) {
  const section: SupplierSheetSectionProps = {
    values,
    disabled,
    onChange,
    idPrefix,
    sectionClassName,
  };

  return (
    <ErpSplitFormCanvas className={canvasClassName}>
      <SupplierSheetIdentitySection
        {...section}
        mode={mode}
        avatarFallbackName={avatarFallbackName}
        codeCheck={codeCheck}
      />
      <SupplierSheetContactSection {...section} />
      <SupplierSheetBankSection
        {...section}
        mode={mode}
        existingHasBank={existingHasBank}
        pendingBankStatus={pendingBankStatus}
        pendingBankPayload={pendingBankPayload}
        bankModified={bankModified}
      />
    </ErpSplitFormCanvas>
  );
}
