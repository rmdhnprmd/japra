"use client";

import type { ApBillDto, CashBankAccountDto } from "@japra/api-contract";
import { useState } from "react";
import { ApBillCard } from "@/components/erp/finance/ap/ApBillCard";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

interface ApBillsListProps {
  bills: ApBillDto[];
  isFiltered?: boolean;
  accounts: CashBankAccountDto[];
  currentUserId: string | undefined;
  canVerify: boolean;
  canPay: boolean;
  submitting: boolean;
  onVerify: (billId: string) => Promise<void>;
  onEscalateVerify: (billId: string) => Promise<void>;
  onPay: (
    billId: string,
    payload: { amount?: number; cash_bank_account_id: string; transfer_reference: string },
  ) => Promise<boolean>;
  onRequestEmergencySettlement: (bill: ApBillDto) => Promise<void>;
}

export function ApBillsList({
  bills,
  isFiltered = false,
  accounts,
  currentUserId,
  canVerify,
  canPay,
  submitting,
  onVerify,
  onEscalateVerify,
  onPay,
  onRequestEmergencySettlement,
}: ApBillsListProps) {
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [transferRef, setTransferRef] = useState("");

  if (bills.length === 0) {
    return (
      <ErpStatusBox
        message={
          isFiltered
            ? "No Supplier Bills match the current status or search filter."
            : "No Supplier Bills found in scope."
        }
      />
    );
  }

  async function handleConfirmPay(billId: string) {
    if (!cashBankAccountId || !transferRef.trim()) return;
    const ok = await onPay(billId, {
      amount: payAmount ? Number(payAmount) : undefined,
      cash_bank_account_id: cashBankAccountId,
      transfer_reference: transferRef.trim(),
    });
    if (ok) {
      setPayingBillId(null);
      setTransferRef("");
    }
  }

  return (
    <div className="space-y-3">
      {bills.map((bill) => {
        const branchAccounts = accounts.filter((a) => a.branch_id === bill.branch_id);
        return (
          <ApBillCard
            key={bill.id}
            bill={bill}
            branchAccounts={branchAccounts}
            isSelfMaker={bill.created_by === currentUserId}
            canVerify={canVerify}
            canPay={canPay}
            submitting={submitting}
            isPaying={payingBillId === bill.id}
            cashBankAccountId={cashBankAccountId}
            payAmount={payAmount}
            transferRef={transferRef}
            onVerify={onVerify}
            onEscalateVerify={onEscalateVerify}
            onTogglePayDrawer={() => {
              setPayingBillId(payingBillId === bill.id ? null : bill.id);
              setPayAmount(String(bill.remaining_balance));
              setCashBankAccountId(branchAccounts[0]?.id ?? "");
            }}
            onRequestEmergencySettlement={onRequestEmergencySettlement}
            onCashBankAccountChange={setCashBankAccountId}
            onPayAmountChange={setPayAmount}
            onTransferRefChange={setTransferRef}
            onConfirmPay={handleConfirmPay}
          />
        );
      })}
    </div>
  );
}
