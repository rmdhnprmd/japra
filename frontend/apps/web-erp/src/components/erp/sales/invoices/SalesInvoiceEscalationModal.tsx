"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { AlertTriangle } from "lucide-react";
import { type RefObject, useState } from "react";
import {
  ErpCheckboxField,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPaymentProofField } from "@/components/erp/shared/forms/ErpPaymentProofField";
import { ErpSheetConfirmModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";

interface SalesInvoiceEscalationModalProps {
  open: boolean;
  invoiceNumber: string;
  customerName: string;
  remainingBalance: number;
  pendingCreditNotesAmount?: number;
  pendingCreditNotesCount?: number;
  accounts: CashBankAccountDto[];
  cashBankAccountId: string;
  payAmount?: string;
  transferRef: string;
  paymentProofFile?: File | null;
  submitting: boolean;
  onAccountChange: (value: string) => void;
  onAmountChange?: (value: string) => void;
  onTransferRefChange: (value: string) => void;
  onPaymentProofChange?: (file: File | null) => void;
  onClose: () => void;
  onConfirm: (allowOverpayment?: boolean) => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function SalesInvoiceEscalationModal({
  open,
  invoiceNumber,
  customerName,
  remainingBalance,
  pendingCreditNotesAmount = 0,
  pendingCreditNotesCount = 0,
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
  onClose,
  onConfirm,
  returnFocusRef,
}: SalesInvoiceEscalationModalProps) {
  const [confirmedOverpayKey, setConfirmedOverpayKey] = useState<string | null>(null);

  const effectiveAmount = payAmount !== undefined ? payAmount : String(remainingBalance);
  const parsedAmount = Number(effectiveAmount) || 0;
  const openBalance = Math.max(0, remainingBalance);
  const overpaymentAmount = Math.max(0, parsedAmount - openBalance);
  const isOverpayment = overpaymentAmount > 0.0001;
  const overpayKey = `${invoiceNumber}:${parsedAmount.toFixed(2)}:${openBalance.toFixed(2)}`;
  const allowOverpayment = confirmedOverpayKey === overpayKey;
  const confirmDisabled = parsedAmount <= 0 || (isOverpayment && !allowOverpayment);

  return (
    <ErpSheetConfirmModal
      open={open}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      titleId="sales-invoice-escalation-modal-title"
      subtitle="Tenant Admin Escalation"
      code={invoiceNumber}
      title={`Escalate ${invoiceNumber}`}
      panelClassName="w-full max-w-lg"
      submitting={submitting}
      confirmDisabled={confirmDisabled}
      confirmLabel={submitting ? "Escalating..." : "Escalate to Tenant Admin"}
      confirmVariant="primary"
      onConfirm={() => onConfirm(isOverpayment && allowOverpayment)}
    >
      <div className="space-y-3 text-xs">
        <p className="text-muted">
          Send this open invoice to the Tenant Admin Approval Inbox so AR settlement can be verified directly.
        </p>
        <div className="space-y-1 rounded-xl border border-line bg-bg/70 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted">Customer</span>
            <span className="font-medium text-ink">{customerName}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted">Open AR Balance</span>
            <span className="font-mono font-medium tabular-nums text-ink">
              {formatIdr(remainingBalance)}
            </span>
          </div>
        </div>

        {onAmountChange ? (
          <ErpFormField
            htmlFor="escalate-pay-amount"
            label="Transfer Amount (IDR)"
            hint="Defaults to current open AR balance; enter full transfer amount if customer overpaid."
          >
            <ErpInput
              id="escalate-pay-amount"
              type="number"
              min="0.01"
              step="0.01"
              mono
              value={effectiveAmount}
              disabled={submitting}
              onChange={(e) => onAmountChange(e.target.value)}
            />
          </ErpFormField>
        ) : null}

        {pendingCreditNotesCount > 0 && pendingCreditNotesAmount > 0 ? (
          <ErpCallout
            tone="caution"
            size="sm"
            icon={<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          >
            <span>
              Unposted Credit Note{pendingCreditNotesCount === 1 ? "" : "s"} active:{" "}
              <strong className="font-mono">{formatIdr(pendingCreditNotesAmount)}</strong>.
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
                Overpayment Split: {formatIdr(openBalance)} → AR (1120) + {formatIdr(overpaymentAmount)} → Customer Credit (2115)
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
                    Confirm escalation for full transfer{" "}
                    <strong className="font-mono">{formatIdr(parsedAmount)}</strong> including{" "}
                    <strong className="font-mono">{formatIdr(overpaymentAmount)}</strong> overpayment.
                  </>
                }
              />
            </div>
          </ErpCallout>
        ) : null}

        <ErpFormField
          htmlFor="escalate-cash-bank-account"
          label="Cash / Bank Account (Optional)"
          hint="Optionally specify the receiving bank account for Tenant Admin review."
        >
          <ErpSelect
            id="escalate-cash-bank-account"
            value={cashBankAccountId}
            disabled={submitting}
            onChange={(e) => onAccountChange(e.target.value)}
          >
            <option value="">Let Tenant Admin choose</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name} ({formatIdr(account.balance)})
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>
        <ErpFormField
          htmlFor="escalate-transfer-ref"
          label="Transfer / Escalation Reference (Optional)"
        >
          <ErpInput
            id="escalate-transfer-ref"
            mono
            value={transferRef}
            disabled={submitting}
            autoComplete="off"
            spellCheck={false}
            placeholder={`AR-REQ-${invoiceNumber}`}
            onChange={(e) => onTransferRefChange(e.target.value)}
          />
        </ErpFormField>
        {onPaymentProofChange ? (
          <ErpPaymentProofField
            id="escalate-payment-proof"
            file={paymentProofFile}
            onChange={onPaymentProofChange}
            disabled={submitting}
          />
        ) : null}
      </div>
    </ErpSheetConfirmModal>
  );
}
