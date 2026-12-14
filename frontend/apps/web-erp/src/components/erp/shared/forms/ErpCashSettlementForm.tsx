"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import type { ReactNode } from "react";
import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpButton, ErpInput, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";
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
  allowOverMax?: boolean;
  header?: ReactNode;
  variant?: "card" | "sheet";
  secondaryAction?: ReactNode;
  transferRefField?: ReactNode;
  belowFields?: ReactNode;
  confirmDisabled?: boolean;
}

/**
 * Shared inline Cash/Bank settlement form used for AR receipt verification and AP disbursement.
 * Supports both compact card mode (for table row expansion) and unboxed sheet mode (for split detail canvases).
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
  allowOverMax = false,
  header,
  variant = "card",
  secondaryAction,
  transferRefField,
  belowFields,
  confirmDisabled = false,
}: ErpCashSettlementFormProps) {
  if (variant === "sheet") {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm();
        }}
        className="space-y-4"
      >
        {header}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="min-w-0 sm:col-span-2">
            <label
              htmlFor={accountSelectId}
              className="mb-1.5 block text-[11.5px] font-medium text-muted"
            >
              Cash / Bank Account
            </label>
            <ErpSelect
              id={accountSelectId}
              name={accountSelectId ? "cash_bank_account_id" : undefined}
              aria-label="Cash or bank account"
              noMargin
              required
              value={cashBankAccountId}
              onChange={(e) => onAccountChange(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            >
              <option value="">{emptyAccountLabel}</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatIdr(a.balance)})
                </option>
              ))}
            </ErpSelect>
          </div>

          <div className="min-w-0">
            <label
              htmlFor={amountInputId}
              className="mb-1.5 block text-[11.5px] font-medium text-muted"
            >
              Settlement Amount (IDR)
            </label>
            <ErpInput
              id={amountInputId}
              name={amountInputId ? "pay_amount" : undefined}
              aria-label="Settlement amount"
              noMargin
              mono
              type="number"
              min="0.01"
              max={!allowOverMax && maxAmount && maxAmount > 0 ? maxAmount : undefined}
              step="0.01"
              required
              value={amount}
              onChange={(e) => onAmountChange(e.target.value)}
              placeholder="0"
              className={cn(ERP_SPLIT_INPUT_CLASS, "tabular-nums")}
            />
          </div>

          <div className="min-w-0">
            <label
              htmlFor={transferRefInputId}
              className="mb-1.5 block text-[11.5px] font-medium text-muted"
            >
              Transfer / Bank Reference
            </label>
            {transferRefField ?? (
              <ErpInput
                id={transferRefInputId}
                name={transferRefInputId ? "transfer_reference" : undefined}
                aria-label={transferRefAriaLabel}
                autoComplete="off"
                spellCheck={false}
                noMargin
                mono
                required
                value={transferRef}
                onChange={(e) => onTransferRefChange(e.target.value)}
                placeholder={transferRefPlaceholder}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            )}
          </div>
        </div>

        {belowFields}

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line/70 pt-4">
          {secondaryAction}
          <ErpButton
            type="submit"
            variant="primary"
            size="sm"
            rounded="lg"
            disabled={submitting || confirmDisabled}
          >
            {confirmLabel}
          </ErpButton>
        </div>
      </form>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onConfirm();
      }}
      className="mt-4 space-y-3 rounded-xl border border-line bg-bg/60 p-4"
    >
      {header}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.85fr)_minmax(0,1.25fr)_auto] lg:items-center">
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
          max={!allowOverMax && maxAmount && maxAmount > 0 ? maxAmount : undefined}
          step="0.01"
          required
          value={amount}
          onChange={(e) => onAmountChange(e.target.value)}
          placeholder="Amount"
          className="bg-surface text-xs"
        />
        {transferRefField ?? (
          <ErpInput
            id={transferRefInputId}
            name={transferRefInputId ? "transfer_reference" : undefined}
            aria-label={transferRefAriaLabel}
            autoComplete="off"
            spellCheck={false}
            sizeVariant="compact"
            noMargin
            required
            value={transferRef}
            onChange={(e) => onTransferRefChange(e.target.value)}
            placeholder={transferRefPlaceholder}
            className="bg-surface text-xs"
          />
        )}
        <ErpButton type="submit" size="sm" disabled={submitting || confirmDisabled}>
          {confirmLabel}
        </ErpButton>
      </div>
      {belowFields}
    </form>
  );
}
