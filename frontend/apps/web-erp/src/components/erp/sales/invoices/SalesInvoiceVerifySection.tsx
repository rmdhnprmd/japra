"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { ShieldAlert, X } from "lucide-react";
import type { Ref } from "react";
import { ErpSplitCollapsibleSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { SalesInvoiceVerifyForm } from "./SalesInvoiceVerifyForm";

interface SalesInvoiceVerifySectionProps {
  invoiceId: string;
  open: boolean;
  sectionRef?: Ref<HTMLElement>;
  accounts: CashBankAccountDto[];
  cashBankAccountId: string;
  payAmount: string;
  transferRef: string;
  paymentProofFile?: File | null;
  maxAmount: number;
  pendingCreditNotesAmount?: number;
  pendingCreditNotesCount?: number;
  isSelfMaker?: boolean;
  submitting: boolean;
  onAccountChange: (value: string) => void;
  onAmountChange: (value: string) => void;
  onTransferRefChange: (value: string) => void;
  onPaymentProofChange?: (file: File | null) => void;
  onConfirm: (allowOverpayment?: boolean) => void;
  onRequestEscalation: () => void;
  onClose: () => void;
}

export function SalesInvoiceVerifySection({
  invoiceId,
  open,
  sectionRef,
  accounts,
  cashBankAccountId,
  payAmount,
  transferRef,
  paymentProofFile = null,
  maxAmount,
  pendingCreditNotesAmount = 0,
  pendingCreditNotesCount = 0,
  isSelfMaker = false,
  submitting,
  onAccountChange,
  onAmountChange,
  onTransferRefChange,
  onPaymentProofChange,
  onConfirm,
  onRequestEscalation,
  onClose,
}: SalesInvoiceVerifySectionProps) {
  return (
    <ErpSplitCollapsibleSection
      open={open}
      id="verify-ar-section"
      sectionRef={sectionRef}
      className="scroll-mt-24"
      title="Verify AR Customer Settlement"
      description="Confirm customer transfer against a Cash/Bank account, or escalate to Tenant Admin if blocked by SoD or manager limit."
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
      <SalesInvoiceVerifyForm
        invoiceId={invoiceId}
        variant="sheet"
        accounts={accounts}
        cashBankAccountId={cashBankAccountId}
        payAmount={payAmount}
        transferRef={transferRef}
        paymentProofFile={paymentProofFile}
        maxAmount={maxAmount}
        pendingCreditNotesAmount={pendingCreditNotesAmount}
        pendingCreditNotesCount={pendingCreditNotesCount}
        isSelfMaker={isSelfMaker}
        submitting={submitting}
        onAccountChange={onAccountChange}
        onAmountChange={onAmountChange}
        onTransferRefChange={onTransferRefChange}
        onPaymentProofChange={onPaymentProofChange}
        onConfirm={onConfirm}
        secondaryAction={
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            rounded="lg"
            className="gap-1.5"
            disabled={submitting}
            onClick={onRequestEscalation}
          >
            <ShieldAlert className="size-3.5" aria-hidden />
            <span>Escalate to Tenant Admin</span>
          </ErpButton>
        }
      />
    </ErpSplitCollapsibleSection>
  );
}
