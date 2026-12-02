"use client";

import type { SupplierDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import {
  ErpModalError,
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import type { UpdateSupplierPayload } from "@/lib/workspace/workspaceClient";
import { SupplierBankFields } from "./SupplierBankFields";
import { SupplierProfileFields, type SupplierFormValues } from "./SupplierProfileFields";

interface SupplierEditModalProps {
  open: boolean;
  supplier: SupplierDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSubmit: (supplierId: string, payload: UpdateSupplierPayload) => Promise<boolean>;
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
  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-2xl"
      ariaLabel={supplier ? `Edit Supplier · ${supplier.code}` : "Edit Supplier"}
    >
      {supplier ? (
        <SupplierEditModalContent
          key={supplier.id}
          supplier={supplier}
          submitting={submitting}
          errorMessage={errorMessage}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      ) : null}
    </ErpModal>
  );
}

function SupplierEditModalContent({
  supplier,
  submitting,
  errorMessage,
  onClose,
  onSubmit,
}: {
  supplier: SupplierDto;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (supplierId: string, payload: UpdateSupplierPayload) => Promise<boolean>;
}) {
  const [values, setValues] = useState<SupplierFormValues>({
    code: supplier.code,
    name: supplier.name,
    email: supplier.contact_email ?? "",
    phone: supplier.phone_number ?? "",
    npwp: supplier.tax_id_npwp ?? "",
    terms: String(supplier.payment_terms_days),
    bankCode: supplier.bank_code ?? "",
    bankAccount: supplier.bank_account_number ?? "",
    bankHolder: supplier.bank_account_holder ?? "",
  });

  function updateValues(patch: Partial<SupplierFormValues>) {
    setValues((prev) => ({ ...prev, ...patch }));
  }

  const existingHasBank = Boolean(supplier.bank_account_number);
  const pendingBank = supplier.pending_bank_payload;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    const nextBankCode = values.bankCode.trim().toUpperCase() || null;
    const nextBankAccount = values.bankAccount.trim() || null;
    const nextBankHolder = values.bankHolder.trim() || null;

    const bankModified =
      (nextBankCode ?? "") !== (supplier.bank_code ?? "").toUpperCase() ||
      (nextBankAccount ?? "") !== (supplier.bank_account_number ?? "") ||
      (nextBankHolder ?? "") !== (supplier.bank_account_holder ?? "");

    const payload: UpdateSupplierPayload = {
      name: values.name.trim(),
      contact_email: values.email.trim() || null,
      phone_number: values.phone.trim() || null,
      tax_id_npwp: values.npwp.trim() || null,
      payment_terms_days: Number(values.terms) || 0,
      ...(bankModified
        ? {
            bank_code: nextBankCode,
            bank_account_number: nextBankAccount,
            bank_account_holder: nextBankHolder,
          }
        : {}),
    };

    await onSubmit(supplier.id, payload);
  }

  return (
    <ErpModalFrame
      eyebrow={supplier.code}
      title={`Edit Supplier · ${supplier.name}`}
      align="center"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
        <ErpModalError message={errorMessage} />

        <SupplierProfileFields
          mode="edit"
          idPrefix="edit-supplier"
          values={values}
          onChange={updateValues}
        />

        <div className="rounded-xl border border-line bg-bg/50 p-3.5">
          <p className="text-xs font-semibold text-ink">Disbursement Bank Account</p>
          <p className="mt-0.5 text-[11px] text-muted">
            {existingHasBank
              ? "Modifying an existing bank account automatically routes a request to Approval Inbox (SoD anti-fraud)."
              : "Initial bank account setup saves directly. Future changes will require Approval Inbox sign-off."}
          </p>
          {supplier.bank_change_status === "PENDING_APPROVAL" && pendingBank ? (
            <ErpCallout tone="warning" size="sm" className="mt-2 font-mono text-[11px]">
              Pending Approval: {pendingBank.bank_code ?? "BANK"} ·{" "}
              {pendingBank.bank_account_number ?? "—"} ({pendingBank.bank_account_holder ?? "—"})
            </ErpCallout>
          ) : null}

          <SupplierBankFields
            mode="edit"
            idPrefix="edit-supplier"
            values={values}
            onChange={updateValues}
          />
        </div>

        <ErpModalFooter
          onCancel={onClose}
          submitting={submitting}
          submitLabel={submitting ? "Saving..." : "Save Changes"}
        />
      </form>
    </ErpModalFrame>
  );
}
