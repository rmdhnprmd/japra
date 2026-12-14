"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import { maskAccountNumber } from "@/components/erp/finance/cash-bank/cashBankUtils";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpAffixedInput,
  ErpFormField,
  ErpInput,
  ErpLinkButton,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatIdr } from "@/lib/workspace/formatters";

interface BankReconciliationStatementSectionProps {
  accounts: CashBankAccountDto[];
  accountId: string;
  selectedAccount: CashBankAccountDto | null;
  statementDate: string;
  endingBalance: string;
  disabled: boolean;
  onAccountChange: (accountId: string) => void;
  onStatementDateChange: (date: string) => void;
  onEndingBalanceChange: (value: string) => void;
  onApplyBookBalance: () => void;
}

/**
 * Architectural statement identity & ending balance section inside ErpSplitFormCanvas.
 */
export function BankReconciliationStatementSection({
  accounts,
  accountId,
  selectedAccount,
  statementDate,
  endingBalance,
  disabled,
  onAccountChange,
  onStatementDateChange,
  onEndingBalanceChange,
  onApplyBookBalance,
}: BankReconciliationStatementSectionProps) {
  const maskedNumber = selectedAccount
    ? maskAccountNumber(selectedAccount.account_number)
    : null;
  const canMatchBookBalance =
    selectedAccount !== null &&
    String(selectedAccount.balance) !== endingBalance.trim();

  return (
    <ErpSplitFormSection
      title="Statement Details"
      description="Select the account and enter the ending balance printed on your bank statement."
    >
      {accounts.length === 0 ? (
        <ErpCallout tone="warning" size="md" className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              No Cash or Bank accounts exist in the active branch scope yet.
              Create an account before starting a bank reconciliation.
            </span>
            <ErpLinkButton href="/finance/cash-bank/accounts/create" size="sm">
              <Plus className="size-3.5" aria-hidden />
              <span>Create Account</span>
            </ErpLinkButton>
          </div>
        </ErpCallout>
      ) : null}

      <div className="space-y-5">
        <ErpFormField
          htmlFor="bank-rec-account"
          label="Bank / Cash Account"
          required
          hint={
            selectedAccount ? (
              <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums">
                <span>COA {selectedAccount.coa_code ?? "Auto"}</span>
                {maskedNumber ? (
                  <>
                    <span aria-hidden>·</span>
                    <span>{maskedNumber}</span>
                  </>
                ) : null}
                <span aria-hidden>·</span>
                <span>Book balance: {formatIdr(selectedAccount.balance)}</span>
              </span>
            ) : undefined
          }
        >
          <ErpSelect
            id="bank-rec-account"
            name="cash_bank_account_id"
            required
            disabled={disabled || accounts.length === 0}
            value={accountId}
            onChange={(e) => onAccountChange(e.target.value)}
            noMargin
            className={ERP_SPLIT_INPUT_CLASS}
          >
            <option value="">Select Bank/Cash Account...</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.coa_code ?? "No COA"} · Book: {formatIdr(a.balance)})
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          <ErpFormField
            htmlFor="bank-rec-date"
            label="Statement Date"
            required
          >
            <ErpInput
              id="bank-rec-date"
              name="statement_date"
              type="date"
              required
              disabled={disabled}
              value={statementDate}
              onChange={(e) => onStatementDateChange(e.target.value)}
              noMargin
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <ErpFormField
            htmlFor="bank-rec-ending"
            label="Statement Ending Balance"
            required
            labelAction={
              canMatchBookBalance ? (
                <button
                  type="button"
                  onClick={onApplyBookBalance}
                  disabled={disabled}
                  className="cursor-pointer text-[11px] font-medium text-accent transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Match book balance
                </button>
              ) : undefined
            }
          >
            <ErpAffixedInput
              id="bank-rec-ending"
              name="statement_ending_balance"
              type="number"
              step="1"
              required
              disabled={disabled}
              placeholder="0"
              value={endingBalance}
              onChange={(e) => onEndingBalanceChange(e.target.value)}
              prefix="Rp"
              containerClassName="mt-1.5 h-10 gap-2 bg-surface border-line-strong/80 px-3 shadow-2xs"
              inputClassName="text-[13px]"
            />
          </ErpFormField>
        </div>
      </div>
    </ErpSplitFormSection>
  );
}
