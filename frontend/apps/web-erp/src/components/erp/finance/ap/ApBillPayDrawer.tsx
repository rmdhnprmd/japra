"use client";

import type { ApBillDto, CashBankAccountDto } from "@japra/api-contract";
import { ErpCashSettlementForm } from "@/components/erp/shared/forms/ErpCashSettlementForm";

interface ApBillPayDrawerProps {
  bill: ApBillDto;
  branchAccounts: CashBankAccountDto[];
  cashBankAccountId: string;
  payAmount: string;
  transferRef: string;
  submitting: boolean;
  onCashBankAccountChange: (value: string) => void;
  onPayAmountChange: (value: string) => void;
  onTransferRefChange: (value: string) => void;
  onConfirmPay: (billId: string) => Promise<void>;
}

export function ApBillPayDrawer({
  bill,
  branchAccounts,
  cashBankAccountId,
  payAmount,
  transferRef,
  submitting,
  onCashBankAccountChange,
  onPayAmountChange,
  onTransferRefChange,
  onConfirmPay,
}: ApBillPayDrawerProps) {
  return (
    <ErpCashSettlementForm
      accounts={branchAccounts}
      cashBankAccountId={cashBankAccountId}
      amount={payAmount}
      transferRef={transferRef}
      submitting={submitting}
      onAccountChange={onCashBankAccountChange}
      onAmountChange={onPayAmountChange}
      onTransferRefChange={onTransferRefChange}
      onConfirm={() => void onConfirmPay(bill.id)}
      confirmLabel="Confirm Disbursement"
      emptyAccountLabel="Select Branch Cash/Bank..."
      accountSelectId={`ap-cash-account-${bill.id}`}
      amountInputId={`ap-pay-amount-${bill.id}`}
      transferRefInputId={`ap-transfer-ref-${bill.id}`}
      maxAmount={bill.remaining_balance}
      header={
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-[11px]">
          <span className="font-medium text-muted">Beneficiary Bank Account:</span>
          {bill.supplier_bank_account_number ? (
            <span className="font-mono font-semibold text-ink">
              {bill.supplier_bank_code ? `${bill.supplier_bank_code} · ` : ""}
              {bill.supplier_bank_account_number}
              {bill.supplier_bank_account_holder ? ` (${bill.supplier_bank_account_holder})` : ""}
            </span>
          ) : (
            <span className="text-warning-ink">
              No disbursement bank account registered for {bill.supplier_name ?? "supplier"}.
            </span>
          )}
        </div>
      }
    />
  );
}
