"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { ErpCashSettlementForm } from "@/components/erp/shared/forms/ErpCashSettlementForm";

interface SalesInvoiceVerifyFormProps {
  accounts: CashBankAccountDto[];
  cashBankAccountId: string;
  payAmount: string;
  transferRef: string;
  submitting: boolean;
  onAccountChange: (value: string) => void;
  onAmountChange: (value: string) => void;
  onTransferRefChange: (value: string) => void;
  onConfirm: () => void;
}

/**
 * Inline AR settlement verification form rendered inside a Sales Invoice card.
 */
export function SalesInvoiceVerifyForm({
  accounts,
  cashBankAccountId,
  payAmount,
  transferRef,
  submitting,
  onAccountChange,
  onAmountChange,
  onTransferRefChange,
  onConfirm,
}: SalesInvoiceVerifyFormProps) {
  return (
    <ErpCashSettlementForm
      accounts={accounts}
      cashBankAccountId={cashBankAccountId}
      amount={payAmount}
      transferRef={transferRef}
      submitting={submitting}
      onAccountChange={onAccountChange}
      onAmountChange={onAmountChange}
      onTransferRefChange={onTransferRefChange}
      onConfirm={onConfirm}
      confirmLabel="Confirm AR Receipt"
      transferRefPlaceholder="Transfer / Bank Statement Ref"
      transferRefAriaLabel="Transfer or bank statement reference"
    />
  );
}
