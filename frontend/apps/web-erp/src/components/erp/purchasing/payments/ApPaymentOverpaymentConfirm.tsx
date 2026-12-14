"use client";

import { formatIdr } from "@japra/shared";
import { AlertTriangle } from "lucide-react";
import { ErpCheckbox } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

interface ApPaymentOverpaymentConfirmProps {
  paidAmount: number;
  allocatedTotal: number;
  unallocatedAmount: number;
  allocationExceedsPayment: boolean;
  hasBillExceedingBalance: boolean;
  bankBalanceExceeded: boolean;
  bankBalance: number;
  needsOverpaymentConfirmation: boolean;
  settlementWithoutAllocations: boolean;
  confirmOverpayment: boolean;
  onConfirmOverpaymentChange: (checked: boolean) => void;
  submitting: boolean;
}

export function ApPaymentOverpaymentConfirm({
  paidAmount,
  allocatedTotal,
  unallocatedAmount,
  allocationExceedsPayment,
  hasBillExceedingBalance,
  bankBalanceExceeded,
  bankBalance,
  needsOverpaymentConfirmation,
  settlementWithoutAllocations,
  confirmOverpayment,
  onConfirmOverpaymentChange,
  submitting,
}: ApPaymentOverpaymentConfirmProps) {
  const showPrompt =
    allocationExceedsPayment ||
    hasBillExceedingBalance ||
    bankBalanceExceeded ||
    needsOverpaymentConfirmation ||
    (settlementWithoutAllocations && paidAmount > 0);

  if (!showPrompt) return null;

  return (
    <div className="space-y-3">
      {bankBalanceExceeded ? (
        <ErpGovernanceNote icon={AlertTriangle} tone="danger" title="Insufficient Cash / Bank Balance">
          Disbursement ({formatIdr(paidAmount)}) exceeds selected account balance ({formatIdr(bankBalance)}).
        </ErpGovernanceNote>
      ) : null}

      {allocationExceedsPayment ? (
        <ErpGovernanceNote icon={AlertTriangle} tone="danger" title="Allocation Exceeds Disbursement">
          Allocated bill sum ({formatIdr(allocatedTotal)}) exceeds gross payment ({formatIdr(paidAmount)}).
        </ErpGovernanceNote>
      ) : null}

      {hasBillExceedingBalance ? (
        <ErpGovernanceNote icon={AlertTriangle} tone="danger" title="Bill Balance Exceeded">
          One or more bill allocations exceed that bill&apos;s remaining open AP balance.
        </ErpGovernanceNote>
      ) : null}

      {needsOverpaymentConfirmation ? (
        <div className="space-y-2.5">
          <ErpGovernanceNote icon={AlertTriangle} tone="warning" title="Unallocated Supplier Credit">
            Surplus of <span className="font-mono font-semibold text-ink">{formatIdr(unallocatedAmount)}</span>{" "}
            will be recorded into Supplier Credit Receivable (1125).
          </ErpGovernanceNote>
          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line bg-surface p-2.5 text-xs text-ink">
            <ErpCheckbox checked={confirmOverpayment} disabled={submitting} onChange={(e) => onConfirmOverpaymentChange(e.target.checked)} />
            <span>Confirm recording {formatIdr(unallocatedAmount)} surplus into Supplier Credit (1125)</span>
          </label>
        </div>
      ) : null}

      {settlementWithoutAllocations && paidAmount > 0 ? (
        <div className="space-y-2.5">
          <ErpGovernanceNote icon={AlertTriangle} tone="warning" title="No Bills Allocated">
            No bills selected. Allocate a bill or confirm recording {formatIdr(paidAmount)} as a Supplier Deposit (1125).
          </ErpGovernanceNote>
          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line bg-surface p-2.5 text-xs text-ink">
            <ErpCheckbox checked={confirmOverpayment} disabled={submitting} onChange={(e) => onConfirmOverpaymentChange(e.target.checked)} />
            <span>Record as Supplier Deposit (1125) without bill allocations</span>
          </label>
        </div>
      ) : null}
    </div>
  );
}
