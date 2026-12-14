"use client";

import type { SupplierDto } from "@japra/api-contract";
import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  buildUpdateSupplierPayload,
  hasRequiredSupplierProfileFields,
  hasSupplierBankChanges,
  hasSupplierProfileChanges,
  INITIAL_SUPPLIER_FORM_VALUES,
  supplierToFormValues,
  type SupplierFormValues,
} from "@/components/erp/purchasing/suppliers/supplierFormUtils";
import { SupplierSheetFields } from "@/components/erp/purchasing/suppliers/SupplierSheetFields";
import {
  ErpLockedCodeBadge,
  ErpModalDirtyStatus,
  ErpSheetModal,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import type { UpdateSupplierPayload } from "@/lib/workspace/workspaceClient";

interface SupplierEditModalProps {
  open: boolean;
  supplier: SupplierDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSubmit: (
    supplierId: string,
    payload: UpdateSupplierPayload,
  ) => Promise<boolean>;
}

export function SupplierEditModal({
  open,
  supplier,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSubmit,
}: SupplierEditModalProps) {
  const isOpen = open && Boolean(supplier);
  const [values, setValues] = useState<SupplierFormValues>(
    INITIAL_SUPPLIER_FORM_VALUES,
  );
  const [prevSupplier, setPrevSupplier] = useState<SupplierDto | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (supplier !== prevSupplier || isOpen !== prevOpen) {
    setPrevSupplier(supplier);
    setPrevOpen(isOpen);
    if (isOpen && supplier) {
      setValues(supplierToFormValues(supplier));
    }
  }

  function handlePatch(patch: Partial<SupplierFormValues>) {
    setValues((prev) => ({ ...prev, ...patch }));
  }

  const initialValues = supplier
    ? supplierToFormValues(supplier)
    : INITIAL_SUPPLIER_FORM_VALUES;
  const canSubmit = hasRequiredSupplierProfileFields(values);
  const isDirty = supplier
    ? hasSupplierProfileChanges(values, initialValues)
    : false;
  const existingHasBank = Boolean(supplier?.bank_account_number);
  const bankModified = supplier
    ? hasSupplierBankChanges(values, supplier)
    : false;
  const willRouteBankApproval = Boolean(existingHasBank && bankModified);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supplier || !canSubmit || !isDirty) return;
    await onSubmit(supplier.id, buildUpdateSupplierPayload(values, supplier));
  }

  return (
    <ErpSheetModal
      open={isOpen}
      onClose={onClose}
      onExited={onExited}
      title="Edit Supplier Profile"
      titleId="edit-supplier-modal-title"
      titleBadge={
        <ErpLockedCodeBadge
          code={values.code || supplier?.code}
          title="Supplier code is permanent once registered"
        />
      }
      subtitle="Update vendor identity, PIC, contact channels, address, NPWP tax ID, payment terms, and disbursement bank."
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!canSubmit || !isDirty}
      submitLabel={submitting ? "Saving Changes..." : "Save Changes"}
      submitIcon={<Check className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={canSubmit}
          isDirty={isDirty}
          dirtyLabel={
            willRouteBankApproval
              ? "Unsaved changes · bank update routes to Approval Inbox"
              : "Unsaved changes"
          }
        />
      }
    >
      <SupplierSheetFields
        mode="edit"
        values={values}
        disabled={submitting}
        onChange={handlePatch}
        avatarFallbackName={supplier?.name}
        existingHasBank={existingHasBank}
        pendingBankStatus={supplier?.bank_change_status}
        pendingBankPayload={supplier?.pending_bank_payload}
        bankModified={bankModified}
        canvasClassName="px-5 py-6 sm:px-7 sm:py-6 lg:px-7 lg:py-6"
        sectionClassName="py-6"
      />
    </ErpSheetModal>
  );
}
