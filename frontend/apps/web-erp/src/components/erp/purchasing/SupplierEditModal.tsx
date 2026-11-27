"use client";

import type { SupplierDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
import type { UpdateSupplierPayload } from "@/lib/workspace/workspaceClient";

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
  const [name, setName] = useState(supplier.name);
  const [email, setEmail] = useState(supplier.contact_email ?? "");
  const [phone, setPhone] = useState(supplier.phone_number ?? "");
  const [npwp, setNpwp] = useState(supplier.tax_id_npwp ?? "");
  const [terms, setTerms] = useState(String(supplier.payment_terms_days));
  const [bankCode, setBankCode] = useState(supplier.bank_code ?? "");
  const [bankAccount, setBankAccount] = useState(supplier.bank_account_number ?? "");
  const [bankHolder, setBankHolder] = useState(supplier.bank_account_holder ?? "");

  const existingHasBank = Boolean(supplier.bank_account_number);
  const pendingBank = supplier.pending_bank_payload;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    const nextBankCode = bankCode.trim().toUpperCase() || null;
    const nextBankAccount = bankAccount.trim() || null;
    const nextBankHolder = bankHolder.trim() || null;

    const bankModified =
      (nextBankCode ?? "") !== (supplier.bank_code ?? "").toUpperCase() ||
      (nextBankAccount ?? "") !== (supplier.bank_account_number ?? "") ||
      (nextBankHolder ?? "") !== (supplier.bank_account_holder ?? "");

    const payload: UpdateSupplierPayload = {
      name: name.trim(),
      contact_email: email.trim() || null,
      phone_number: phone.trim() || null,
      tax_id_npwp: npwp.trim() || null,
      payment_terms_days: Number(terms) || 0,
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
    <div className="max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-xl">
      <div className="flex items-center justify-between border-b border-line pb-3">
        <div>
          <p className="font-mono text-[11px] font-semibold text-accent">{supplier.code}</p>
          <h2 className="font-display text-base font-semibold text-ink">
            Edit Supplier · {supplier.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink"
        >
          Close
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
        {errorMessage ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
            {errorMessage}
          </div>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-supplier-code" className="block font-medium text-ink">Supplier Code</label>
            <input
              id="edit-supplier-code"
              name="code"
              type="text"
              value={supplier.code}
              disabled
              className="mt-1 w-full rounded-lg border border-line bg-bg/60 px-3 py-2 font-mono text-muted"
            />
          </div>
          <div>
            <label htmlFor="edit-supplier-name" className="block font-medium text-ink">Legal / Trading Name *</label>
            <input
              id="edit-supplier-name"
              name="name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
            />
          </div>
          <div>
            <label htmlFor="edit-supplier-email" className="block font-medium text-ink">Contact Email</label>
            <input
              id="edit-supplier-email"
              name="contact_email"
              type="email"
              autoComplete="email"
              placeholder="vendor@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
            />
          </div>
          <div>
            <label htmlFor="edit-supplier-phone" className="block font-medium text-ink">Phone Number</label>
            <input
              id="edit-supplier-phone"
              name="phone_number"
              type="tel"
              autoComplete="tel"
              placeholder="0812..."
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
            />
          </div>
          <div>
            <label htmlFor="edit-supplier-npwp" className="block font-medium text-ink">NPWP (Optional)</label>
            <input
              id="edit-supplier-npwp"
              name="tax_id_npwp"
              type="text"
              placeholder="00.000.000.0-000.000"
              value={npwp}
              onChange={(e) => setNpwp(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
            />
          </div>
          <div>
            <label htmlFor="edit-supplier-terms" className="block font-medium text-ink">Payment Terms (Days) *</label>
            <input
              id="edit-supplier-terms"
              name="payment_terms_days"
              type="number"
              min="0"
              max="365"
              required
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
            />
          </div>
        </div>

        <div className="rounded-xl border border-line bg-bg/50 p-3.5">
          <p className="text-xs font-semibold text-ink">Disbursement Bank Account</p>
          <p className="mt-0.5 text-[11px] text-muted">
            {existingHasBank
              ? "Modifying an existing bank account automatically routes a request to Approval Inbox (SoD anti-fraud)."
              : "Initial bank account setup saves directly. Future changes will require Approval Inbox sign-off."}
          </p>
          {supplier.bank_change_status === "PENDING_APPROVAL" && pendingBank ? (
            <p className="mt-2 rounded-lg bg-tint-peach px-2.5 py-1.5 font-mono text-[11px] text-[var(--tint-ink-peach)]">
              Pending Approval: {pendingBank.bank_code ?? "BANK"} ·{" "}
              {pendingBank.bank_account_number ?? "—"} ({pendingBank.bank_account_holder ?? "—"})
            </p>
          ) : null}
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="edit-supplier-bank-code" className="block font-medium text-ink">Bank Code</label>
              <input
                id="edit-supplier-bank-code"
                name="bank_code"
                type="text"
                placeholder="e.g. BCA"
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
              />
            </div>
            <div>
              <label htmlFor="edit-supplier-bank-account" className="block font-medium text-ink">Account Number</label>
              <input
                id="edit-supplier-bank-account"
                name="bank_account_number"
                type="text"
                placeholder="Account number"
                value={bankAccount}
                onChange={(e) => setBankAccount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
              />
            </div>
            <div>
              <label htmlFor="edit-supplier-bank-holder" className="block font-medium text-ink">Account Holder</label>
              <input
                id="edit-supplier-bank-holder"
                name="bank_account_holder"
                type="text"
                placeholder="Holder name"
                value={bankHolder}
                onChange={(e) => setBankHolder(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-ink"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-2 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
