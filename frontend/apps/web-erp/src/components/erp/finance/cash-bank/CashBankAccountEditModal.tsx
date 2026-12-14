"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { Check, Landmark } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpCodeBadge,
  ErpSheetModal,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

interface CashBankAccountEditModalProps {
  account: CashBankAccountDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSave: (
    accountId: string,
    payload: {
      name: string;
      bank_name?: string | null;
      account_number?: string | null;
    },
  ) => Promise<boolean>;
}

/**
 * Quiet-luxury modal to edit Cash/Bank account identity fields (name, bank, account number).
 */
export function CashBankAccountEditModal({
  account,
  submitting,
  errorMessage,
  onClose,
  onSave,
}: CashBankAccountEditModalProps) {
  const isOpen = Boolean(account);
  const [name, setName] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [prevAccount, setPrevAccount] = useState<CashBankAccountDto | null>(null);

  if (account !== prevAccount) {
    setPrevAccount(account);
    if (account) {
      setName(account.name);
      setBankName(account.bank_name ?? "");
      setAccountNumber(account.account_number ?? "");
    }
  }

  const trimmedName = name.trim();
  const isDirty = Boolean(
    account &&
      (trimmedName !== account.name ||
        (bankName.trim() || null) !== (account.bank_name || null) ||
        (accountNumber.trim() || null) !== (account.account_number || null)),
  );
  const canSubmit = Boolean(account && trimmedName.length > 0 && isDirty);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!account || !canSubmit || submitting) return;
    const ok = await onSave(account.id, {
      name: trimmedName,
      bank_name: bankName.trim() || null,
      account_number: accountNumber.trim() || null,
    });
    if (ok) {
      onClose();
    }
  }

  return (
    <ErpSheetModal
      open={isOpen}
      onClose={onClose}
      title="Edit Cash / Bank Account"
      titleId="cb-edit-account-modal-title"
      titleBadge={
        account?.coa_code ? (
          <ErpCodeBadge code={`COA ${account.coa_code}`} title="Linked COA" />
        ) : undefined
      }
      subtitle="Update account display name or banking details without changing its GL mapping."
      panelClassName="w-full max-w-lg"
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!canSubmit}
      submitVariant="cta"
      submitIcon={<Check className="size-3.5" aria-hidden />}
      submitLabel={submitting ? "Saving..." : "Save Changes"}
      footerLeading={account ? `${account.account_type} · ${account.branch_name ?? "Branch"}` : undefined}
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <div className="space-y-4">
          <ErpFormField htmlFor="cb-edit-name" label="Account Name" required>
            <ErpInput
              id="cb-edit-name"
              name="name"
              required
              noMargin
              maxLength={120}
              disabled={submitting}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. BCA Operational Main"
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField htmlFor="cb-edit-bank-name" label="Bank / Institution">
              <ErpInput
                id="cb-edit-bank-name"
                name="bank_name"
                noMargin
                maxLength={120}
                disabled={submitting}
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="e.g. Bank Central Asia"
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>

            <ErpFormField htmlFor="cb-edit-account-number" label="Account Number">
              <ErpInput
                id="cb-edit-account-number"
                name="account_number"
                noMargin
                mono
                maxLength={60}
                disabled={submitting}
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="e.g. 5210-8891-00"
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </div>

          <ErpGovernanceNote icon={Landmark} tone="muted" title="GL Link Preserved">
            Linked COA ({account?.coa_code ?? "—"}) and current book balance remain locked
            so historical journal entries and bank reconciliations stay consistent.
          </ErpGovernanceNote>
        </div>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
