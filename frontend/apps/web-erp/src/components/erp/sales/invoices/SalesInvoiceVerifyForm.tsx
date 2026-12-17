"use client";

import type {
  CashBankAccountDto,
  SalesInvoiceArRecentReferenceDto,
} from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { type ReactNode, useState } from "react";
import { ErpCashSettlementForm } from "@/components/erp/shared/forms/ErpCashSettlementForm";
import { ErpCheckboxField } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPaymentProofField } from "@/components/erp/shared/forms/ErpPaymentProofField";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import {
  SalesInvoiceArReferencePicker,
  SalesInvoiceArReferenceStatusBanner,
} from "./SalesInvoiceArReferenceField";
import { useSalesInvoiceArReferenceContext } from "./useSalesInvoiceArReferenceContext";

interface SalesInvoiceVerifyFormProps {
  invoiceId?: string;
  accounts: CashBankAccountDto[];
  cashBankAccountId: string;
  payAmount: string;
  transferRef: string;
  paymentProofFile?: File | null;
  submitting: boolean;
  onAccountChange: (value: string) => void;
  onAmountChange: (value: string) => void;
  onTransferRefChange: (value: string) => void;
  onPaymentProofChange?: (file: File | null) => void;
  onConfirm: (allowOverpayment?: boolean) => void;
  maxAmount?: number;
  pendingCreditNotesAmount?: number;
  pendingCreditNotesCount?: number;
  isSelfMaker?: boolean;
  variant?: "card" | "sheet";
  secondaryAction?: ReactNode;
}

/**
 * Inline AR settlement verification form rendered inside a Sales Invoice table row or detail sheet.
 */
export function SalesInvoiceVerifyForm({
  invoiceId,
  accounts,
  cashBankAccountId,
  payAmount,
  transferRef,
  paymentProofFile = null,
  submitting,
  onAccountChange,
  onAmountChange,
  onTransferRefChange,
  onPaymentProofChange,
  onConfirm,
  maxAmount,
  pendingCreditNotesAmount = 0,
  pendingCreditNotesCount = 0,
  isSelfMaker = false,
  variant = "card",
  secondaryAction,
}: SalesInvoiceVerifyFormProps) {
  const refContext = useSalesInvoiceArReferenceContext(invoiceId, transferRef);
  const [ackedCrossCustomerKey, setAckedCrossCustomerKey] = useState<string | null>(null);
  const [confirmedOverpayKey, setConfirmedOverpayKey] = useState<string | null>(null);

  const ackKey = `${invoiceId ?? ""}:${transferRef.trim().toLowerCase()}`;
  const confirmedCrossCustomer = ackedCrossCustomerKey === ackKey;

  const parsedAmount = Number(payAmount) || 0;
  const openBalance = Math.max(0, maxAmount ?? 0);
  const overpaymentAmount = Math.max(0, parsedAmount - openBalance);
  const isOverpayment = maxAmount !== undefined && overpaymentAmount > 0.0001;
  const overpayKey = `${invoiceId ?? ""}:${parsedAmount.toFixed(2)}:${openBalance.toFixed(2)}`;
  const allowOverpayment = confirmedOverpayKey === overpayKey;
  const needsOverpaymentAck = isOverpayment && !allowOverpayment;

  const needsCrossCustomerAck =
    refContext.otherCustomerMatches.length > 0 && !confirmedCrossCustomer;

  function handleSelectRecent(item: SalesInvoiceArRecentReferenceDto) {
    onTransferRefChange(item.reference);
    if (
      item.cash_bank_account_id &&
      accounts.some((acc) => acc.id === item.cash_bank_account_id)
    ) {
      onAccountChange(item.cash_bank_account_id);
    }
  }

  function handleConfirm() {
    if (needsCrossCustomerAck || needsOverpaymentAck || isSelfMaker) return;
    onConfirm(isOverpayment && allowOverpayment);
  }

  return (
    <ErpCashSettlementForm
      accounts={accounts}
      cashBankAccountId={cashBankAccountId}
      amount={payAmount}
      transferRef={transferRef}
      submitting={submitting}
      confirmDisabled={needsCrossCustomerAck || needsOverpaymentAck || isSelfMaker}
      allowOverMax
      header={
        isSelfMaker ? (
          <ErpCallout
            tone="warning"
            size="sm"
            icon={<ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />}
          >
            <span>
              <strong>SoD Maker Guard:</strong> You created this invoice, so direct AR confirmation is disabled. Use <strong>Escalate to Tenant Admin</strong> to submit verification.
            </span>
          </ErpCallout>
        ) : undefined
      }
      onAccountChange={onAccountChange}
      onAmountChange={onAmountChange}
      onTransferRefChange={onTransferRefChange}
      onConfirm={handleConfirm}
      confirmLabel="Confirm AR Receipt"
      transferRefPlaceholder="Transfer / Bank Statement Ref"
      transferRefAriaLabel="Transfer or bank statement reference"
      accountSelectId={variant === "sheet" ? "ar-cash-bank-account" : undefined}
      amountInputId={variant === "sheet" ? "ar-settlement-amount" : undefined}
      transferRefInputId={variant === "sheet" ? "ar-transfer-reference" : undefined}
      maxAmount={maxAmount}
      variant={variant}
      secondaryAction={secondaryAction}
      transferRefField={
        invoiceId ? (
          <SalesInvoiceArReferencePicker
            id={variant === "sheet" ? "ar-transfer-reference" : undefined}
            ariaLabel="Transfer or bank statement reference"
            placeholder="Transfer / Bank Statement Ref"
            value={transferRef}
            onChange={onTransferRefChange}
            onSelectRecent={handleSelectRecent}
            recentReferences={refContext.recentReferences}
            checkingReference={refContext.checkingReference}
            variant={variant}
          />
        ) : undefined
      }
      belowFields={
        <div className="space-y-2.5">
          {pendingCreditNotesCount > 0 && pendingCreditNotesAmount > 0 ? (
            <ErpCallout
              tone="caution"
              size="sm"
              icon={<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
            >
              <span>
                There {pendingCreditNotesCount === 1 ? "is" : "are"} <strong>{pendingCreditNotesCount}</strong> unposted Credit Note{pendingCreditNotesCount === 1 ? "" : "s"} totaling <strong className="font-mono">{formatIdr(pendingCreditNotesAmount)}</strong>. Posting will reduce open AR.
              </span>
            </ErpCallout>
          ) : null}

          {isOverpayment ? (
            <ErpCallout
              tone="warning"
              size="sm"
              icon={<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
            >
              <div className="space-y-1.5">
                <p className="font-semibold">
                  Overpayment Split: {formatIdr(openBalance)} → AR (1120) + {formatIdr(overpaymentAmount)} → Customer Overpayment Liability (2115)
                </p>
                <ErpCheckboxField
                  alignTop
                  className="size-4 shrink-0"
                  labelClassName="cursor-pointer"
                  checked={allowOverpayment}
                  onChange={(e) =>
                    setConfirmedOverpayKey(e.target.checked ? overpayKey : null)
                  }
                  label={
                    <>
                      Confirm customer actually transferred{" "}
                      <strong className="font-mono">{formatIdr(parsedAmount)}</strong> and record{" "}
                      <strong className="font-mono">{formatIdr(overpaymentAmount)}</strong> as Customer Credit Liability (2115).
                    </>
                  }
                />
              </div>
            </ErpCallout>
          ) : null}

          {invoiceId ? (
            <SalesInvoiceArReferenceStatusBanner
              sameCustomerMatches={refContext.sameCustomerMatches}
              otherCustomerMatches={refContext.otherCustomerMatches}
              confirmedCrossCustomer={confirmedCrossCustomer}
              onConfirmedCrossCustomerChange={(checked) =>
                setAckedCrossCustomerKey(checked ? ackKey : null)
              }
            />
          ) : null}

          {onPaymentProofChange ? (
            <ErpPaymentProofField
              id={
                variant === "sheet"
                  ? "ar-payment-proof"
                  : `ar-payment-proof-${invoiceId ?? "card"}`
              }
              file={paymentProofFile}
              onChange={onPaymentProofChange}
              disabled={submitting}
            />
          ) : null}
        </div>
      }
    />
  );
}
