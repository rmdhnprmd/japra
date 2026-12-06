"use client";

import { CheckCircle2, CreditCard, ShieldAlert } from "lucide-react";
import { useState } from "react";
import {
  ApBillDetailContent,
  ApBillDetailSidebar,
  buildApBillMetaItems,
} from "@/components/erp/finance/ap/detail/ApBillDetailContent";
import { useApBillDetail } from "@/components/erp/finance/ap/detail/useApBillDetail";
import { BILL_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpDocumentDetailShell } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

export function ApBillDetailWorkspace({ billId }: { billId: string }) {
  const {
    data: bill,
    accounts,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    isSelfMaker,
    canVerify,
    canEscalateVerify,
    canPay,
    canRequestSettlement,
    subtotal,
    taxAmount,
    outstanding,
    handleVerify,
    handleEscalateVerify,
    handlePay,
    handleRequestEmergencySettlement,
  } = useApBillDetail(billId);

  const [isPayOpen, setIsPayOpen] = useState(false);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [transferRef, setTransferRef] = useState("");

  const isPendingVerification = bill?.status === "PENDING_VERIFICATION";
  const isPayable = Boolean(bill && ["APPROVED", "PARTIALLY_PAID"].includes(bill.status));

  const overflowActions: ErpRowActionItem[] = [];
  if (bill && canEscalateVerify && isPendingVerification) {
    overflowActions.push({
      id: "escalate-verify",
      label: "Escalate Verify (TA)",
      icon: ShieldAlert,
      disabled: submitting,
      onSelect: () => {
        void handleEscalateVerify();
      },
    });
  }
  if (bill && canRequestSettlement && isPayable) {
    overflowActions.push({
      id: "request-settlement",
      label: "Request TA Settlement",
      icon: ShieldAlert,
      disabled: submitting,
      onSelect: () => {
        void handleRequestEmergencySettlement();
      },
    });
  }

  async function handleConfirmPay() {
    if (!cashBankAccountId || !transferRef.trim()) return;
    const ok = await handlePay({
      amount: payAmount ? Number(payAmount) : undefined,
      cash_bank_account_id: cashBankAccountId,
      transfer_reference: transferRef.trim(),
    });
    if (ok) {
      setIsPayOpen(false);
      setTransferRef("");
    }
  }

  return (
    <ErpDocumentDetailShell
      backHref="/finance/ap"
      backLabel="Back to AP Disbursement"
      icon="finance"
      title={bill ? bill.bill_number : "AP Bill Details"}
      statusBadge={
        bill ? (
          <ErpStatusBadge tone={BILL_STATUS_TONES[bill.status] ?? "neutral"} mono={false}>
            {formatEnumLabel(bill.status)}
          </ErpStatusBadge>
        ) : undefined
      }
      subtitle={
        bill
          ? `${bill.supplier_name ?? "Supplier"}${bill.po_number ? ` · PO ${bill.po_number}` : " · Direct Bill"}`
          : undefined
      }
      headerActions={
        bill ? (
          <>
            {canVerify && isPendingVerification && !isSelfMaker ? (
              <ErpButton
                type="button"
                size="sm"
                rounded="lg"
                disabled={submitting}
                onClick={() => void handleVerify()}
                className="gap-1.5"
              >
                <CheckCircle2 className="size-3.5" aria-hidden />
                <span>Verify 3-Way Match</span>
              </ErpButton>
            ) : null}
            {canPay && isPayable && !isSelfMaker ? (
              <ErpButton
                type="button"
                variant={isPayOpen ? "secondary" : "cta"}
                size="sm"
                rounded="lg"
                disabled={submitting}
                onClick={() => {
                  setIsPayOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      setPayAmount(String(bill.remaining_balance));
                      setCashBankAccountId((current) => current || accounts[0]?.id || "");
                    }
                    return next;
                  });
                }}
                className="gap-1.5"
              >
                <CreditCard className="size-3.5" aria-hidden />
                <span>{isPayOpen ? "Close Pay Form" : "Pay AP"}</span>
              </ErpButton>
            ) : null}
            {overflowActions.length > 0 ? (
              <ErpRowActionMenu
                ariaLabel={`AP actions for ${bill.bill_number}`}
                items={overflowActions}
                disabled={submitting}
              />
            ) : null}
          </>
        ) : null
      }
      loading={loading}
      notFound={notFound}
      errorMessage={feedback.errorMessage}
      notice={feedback.notice}
      blockPayload={feedback.blockPayload}
      onDismissBlock={() => feedback.setBlockPayload(null)}
      onRetry={() => {
        void reload();
      }}
      traceSlot={bill ? <ErpDocumentTraceWidget trace={bill.trace} /> : null}
      metadataItems={bill ? buildApBillMetaItems(bill) : []}
      sidebar={
        bill ? (
          <ApBillDetailSidebar
            bill={bill}
            subtotal={subtotal}
            taxAmount={taxAmount}
            outstanding={outstanding}
          />
        ) : null
      }
    >
      {bill ? (
        <ApBillDetailContent
          bill={bill}
          branchAccounts={accounts}
          isPayOpen={isPayOpen}
          cashBankAccountId={cashBankAccountId}
          payAmount={payAmount}
          transferRef={transferRef}
          submitting={submitting}
          onCashBankAccountChange={setCashBankAccountId}
          onPayAmountChange={setPayAmount}
          onTransferRefChange={setTransferRef}
          onConfirmPay={handleConfirmPay}
        />
      ) : null}
    </ErpDocumentDetailShell>
  );
}
