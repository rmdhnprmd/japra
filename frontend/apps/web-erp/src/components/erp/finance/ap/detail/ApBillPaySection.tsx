"use client";

import type { ApBillDetailDto, CashBankAccountDto } from "@japra/api-contract";
import { ShieldAlert, X } from "lucide-react";
import type { Ref } from "react";
import { ApBillPayDrawer } from "@/components/erp/finance/ap/ApBillPayDrawer";
import { ErpSplitCollapsibleSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface ApBillPaySectionProps {
  bill: ApBillDetailDto;
  open: boolean;
  sectionRef?: Ref<HTMLElement>;
  branchAccounts: CashBankAccountDto[];
  cashBankAccountId: string;
  payAmount: string;
  transferRef: string;
  paymentProofFile: File | null;
  submitting: boolean;
  canRequestSettlement: boolean;
  onCashBankAccountChange: (value: string) => void;
  onPayAmountChange: (value: string) => void;
  onTransferRefChange: (value: string) => void;
  onPaymentProofChange: (file: File | null) => void;
  onConfirmPay: () => Promise<void>;
  onRequestSettlement: () => Promise<void>;
  onClose: () => void;
}

/**
 * Quiet Luxury collapsible AP disbursement section rendered inline on /finance/ap/[id].
 */
export function ApBillPaySection({
  bill,
  open,
  sectionRef,
  branchAccounts,
  cashBankAccountId,
  payAmount,
  transferRef,
  paymentProofFile,
  submitting,
  canRequestSettlement,
  onCashBankAccountChange,
  onPayAmountChange,
  onTransferRefChange,
  onPaymentProofChange,
  onConfirmPay,
  onRequestSettlement,
  onClose,
}: ApBillPaySectionProps) {
  return (
    <ErpSplitCollapsibleSection
      open={open}
      id="pay-ap-section"
      sectionRef={sectionRef}
      className="scroll-mt-24"
      title="Record AP Disbursement"
      description="Disburse payment from a branch Cash/Bank account to settle open AP (2101 → Cash/Bank)."
      actions={
        <ErpButton
          type="button"
          variant="ghost"
          size="sm"
          rounded="lg"
          disabled={submitting}
          onClick={onClose}
          className="gap-1 text-muted hover:text-ink"
        >
          <X className="size-3.5" aria-hidden />
          <span>Close</span>
        </ErpButton>
      }
    >
      <ApBillPayDrawer
        variant="sheet"
        bill={bill}
        branchAccounts={branchAccounts}
        cashBankAccountId={cashBankAccountId}
        payAmount={payAmount}
        transferRef={transferRef}
        paymentProofFile={paymentProofFile}
        submitting={submitting}
        onCashBankAccountChange={onCashBankAccountChange}
        onPayAmountChange={onPayAmountChange}
        onTransferRefChange={onTransferRefChange}
        onPaymentProofChange={onPaymentProofChange}
        onConfirmPay={() => onConfirmPay()}
        secondaryAction={
          canRequestSettlement ? (
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              rounded="lg"
              disabled={submitting}
              onClick={() => void onRequestSettlement()}
              className="gap-1.5"
            >
              <ShieldAlert className="size-3.5" aria-hidden />
              <span>Request TA Settlement</span>
            </ErpButton>
          ) : undefined
        }
      />
    </ErpSplitCollapsibleSection>
  );
}
