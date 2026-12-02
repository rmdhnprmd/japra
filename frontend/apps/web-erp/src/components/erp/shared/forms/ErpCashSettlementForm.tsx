"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import type { ReactNode } from "react";
import { ErpButton, ErpInput, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";

interface ErpCashSettlementFormProps {
  accounts: CashBankAccountDto[];
  cashBankAccountId: string;
  amount: string;
  transferRef: string;
  submitting: boolean;
  onAccountChange: (value: string) => void;
  onAmountChange: (value: string) => void;
  onTransferRefChange: (value: string) => void;
  onConfirm: () => void;
  confirmLabel: string;
  emptyAccountLabel?: string;
  transferRefPlaceholder?: string;
  transferRefAriaLabel?: string;
  accountSelectId?: string;
  amountInputId?: string;
  transferRefInputId?: string;
  maxAmount?: number;
  header?: ReactNode;
}

/**
 * Shared inline Cash/Bank settlement form used for AR receipt verification and AP disbursement.
 */
export function ErpCashSettlementForm({
  accounts,
  cashBankAccountId,
  amount,
  transferRef,
  submitting,
  onAccountChange,
  onAmountChange,
  onTransferRefChange,
  onConfirm,
  confirmLabel,
  emptyAccountLabel = "Select Cash/Bank...",
  transferRefPlaceholder = "Transfer Reference",
  transferRefAriaLabel = "Transfer reference",
  accountSelectId,
  amountInputId,
  transferRefInputId,
  maxAmount,
  header,
}: ErpCashSettlementFormProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onConfirm();
      }}
      className="mt-4 space-y-3 rounded-xl border border-line bg-bg/60 p-4"
    >
      {header}
      <div className="grid gap-2.5 sm:grid-cols-4">
        <ErpSelect
          id={accountSelectId}
          name={accountSelectId ? "cash_bank_account_id" : undefined}
          aria-label="Cash or bank account"
          sizeVariant="compact"
          noMargin
          required
          value={cashBankAccountId}
          onChange={(e) => onAccountChange(e.target.value)}
          className="bg-surface text-xs"
        >
          <option value="">{emptyAccountLabel}</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({formatIdr(a.balance)})
            </option>
          ))}
        </ErpSelect>
        <ErpInput
          id={amountInputId}
          name={amountInputId ? "pay_amount" : undefined}
          aria-label="Settlement amount"
          sizeVariant="compact"
          noMargin
          mono
          type="number"
          min="0.01"
          max={maxAmount && maxAmount > 0 ? maxAmount : undefined}
          step="0.01"
          required
          value={amount}
          onChange={(e) => onAmountChange(e.target.value)}
          placeholder="Amount"
          className="bg-surface text-xs"
        />
        <ErpInput
          id={transferRefInputId}
          name={transferRefInputId ? "transfer_reference" : undefined}
          aria-label={transferRefAriaLabel}
          sizeVariant="compact"
          noMargin
          required
          value={transferRef}
          onChange={(e) => onTransferRefChange(e.target.value)}
          placeholder={transferRefPlaceholder}
          className="bg-surface text-xs"
        />
        <ErpButton type="submit" size="sm" disabled={submitting}>
          {confirmLabel}
        </ErpButton>
      </div>
    </form>
  );
}
