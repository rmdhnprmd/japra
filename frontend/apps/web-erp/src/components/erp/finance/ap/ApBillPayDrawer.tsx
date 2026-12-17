"use client";

import type { ApBillDto, CashBankAccountDto } from "@japra/api-contract";
import { Landmark } from "lucide-react";
import type { ReactNode } from "react";
import { formatSupplierBeneficiaryAccount } from "@/components/erp/finance/ap/apBillsUtils";
import { ErpCashSettlementForm } from "@/components/erp/shared/forms/ErpCashSettlementForm";
import { ErpPaymentProofField } from "@/components/erp/shared/forms/ErpPaymentProofField";
import { ErpCopyableText } from "@/components/erp/shared/ui/ErpCopyButton";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

interface ApBillPayDrawerProps {
  bill: ApBillDto;
  branchAccounts: CashBankAccountDto[];
  cashBankAccountId: string;
  payAmount: string;
  transferRef: string;
  paymentProofFile?: File | null;
  submitting: boolean;
  variant?: "card" | "sheet";
  secondaryAction?: ReactNode;
  onCashBankAccountChange: (value: string) => void;
  onPayAmountChange: (value: string) => void;
  onTransferRefChange: (value: string) => void;
  onPaymentProofChange?: (file: File | null) => void;
  onConfirmPay: (billId: string) => Promise<void>;
}

export function ApBillPayDrawer({
  bill,
  branchAccounts,
  cashBankAccountId,
  payAmount,
  transferRef,
  paymentProofFile = null,
  submitting,
  variant = "card",
  secondaryAction,
  onCashBankAccountChange,
  onPayAmountChange,
  onTransferRefChange,
  onPaymentProofChange,
  onConfirmPay,
}: ApBillPayDrawerProps) {
  const beneficiaryLabel = formatSupplierBeneficiaryAccount(bill);
  const accountNumber = bill.supplier_bank_account_number?.trim() || "";

  const header =
    variant === "sheet" ? (
      <div className="border-b border-line/70 pb-3.5">
        <ErpGovernanceNote
          icon={Landmark}
          tone={beneficiaryLabel ? "accent" : "warning"}
          title="Beneficiary Bank Account"
          aside={
            beneficiaryLabel && accountNumber ? (
              <ErpCopyableText
                value={accountNumber}
                ariaLabel="Copy beneficiary bank account number"
                textClassName="font-mono text-xs font-semibold text-ink"
              />
            ) : undefined
          }
        >
          {beneficiaryLabel ? (
            <span>
              {bill.supplier_bank_code ? `${bill.supplier_bank_code} · ` : ""}
              {bill.supplier_bank_account_holder || bill.supplier_name || "Registered supplier account"}
            </span>
          ) : (
            <span>
              No disbursement bank account registered for {bill.supplier_name ?? "supplier"}.
            </span>
          )}
        </ErpGovernanceNote>
      </div>
    ) : (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-[11px]">
        <span className="font-medium text-muted">Beneficiary Bank Account:</span>
        {beneficiaryLabel ? (
          <span className="font-mono font-semibold text-ink">{beneficiaryLabel}</span>
        ) : (
          <span className="text-warning-ink">
            No disbursement bank account registered for {bill.supplier_name ?? "supplier"}.
          </span>
        )}
      </div>
    );

  return (
    <ErpCashSettlementForm
      variant={variant}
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
      secondaryAction={secondaryAction}
      header={header}
      belowFields={
        onPaymentProofChange ? (
          <ErpPaymentProofField
            id={`ap-payment-proof-${bill.id}`}
            file={paymentProofFile}
            onChange={onPaymentProofChange}
            disabled={submitting}
            hint=""
          />
        ) : undefined
      }
    />
  );
}
