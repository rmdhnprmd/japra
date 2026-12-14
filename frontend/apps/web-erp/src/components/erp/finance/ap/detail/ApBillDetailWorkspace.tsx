"use client";

import { CheckCircle2, CreditCard, Printer, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatApBillHeaderSubtitle } from "@/components/erp/finance/ap/apBillsUtils";
import { ApBillDetailOverviewSection } from "@/components/erp/finance/ap/detail/ApBillDetailOverviewSection";
import { ApBillDetailSidebar } from "@/components/erp/finance/ap/detail/ApBillDetailSidebar";
import { ApBillPaySection } from "@/components/erp/finance/ap/detail/ApBillPaySection";
import { ApBillThreeWayMatchSection } from "@/components/erp/finance/ap/detail/ApBillThreeWayMatchSection";
import { useApBillDetail } from "@/components/erp/finance/ap/detail/useApBillDetail";
import { BILL_STATUS_TONES } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpBillLineItemsSection } from "@/components/erp/shared/documents/ErpBillLineItemsCard";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPrintPreviewModal } from "@/components/erp/shared/print/ErpPrintPreviewModal";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  downloadApBillPdf,
  fetchApBillPdfBlob,
  type PdfBlobResult,
} from "@/lib/workspace/workspaceClient";

export function ApBillDetailWorkspace({ billId }: { billId: string }) {
  const vm = useApBillDetail(billId);
  const {
    data: bill,
    accounts,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    isPendingVerification,
    isPayable,
    isSelfMaker,
    canVerify,
    canEscalateVerify,
    canPay,
    canRequestSettlement,
    subtotal,
    taxAmount,
    outstanding,
    isPayOpen,
    cashBankAccountId,
    setCashBankAccountId,
    payAmount,
    setPayAmount,
    transferRef,
    setTransferRef,
    paymentProofFile,
    setPaymentProofFile,
    togglePaySection,
    closePaySection,
    confirmPay,
    handleVerify,
    handleEscalateVerify,
    handleRequestEmergencySettlement,
  } = vm;

  const paySectionRef = useRef<HTMLElement | null>(null);
  const [printOpen, setPrintOpen] = useState(false);

  const pdfFilename = bill
    ? `ap-voucher-${bill.bill_number.toLowerCase().replace(/[^a-z0-9._-]+/g, "-")}.pdf`
    : "ap-voucher.pdf";

  const handleFetchPdfBlob = useCallback(
    async (signal?: AbortSignal): Promise<PdfBlobResult> => {
      if (!bill) return { ok: false, error: "No AP Bill loaded." };
      return fetchApBillPdfBlob(bill.id, signal);
    },
    [bill],
  );

  const handleDownloadPdf = useCallback(async () => {
    if (!bill) return { ok: false, error: "No AP Bill loaded." };
    return downloadApBillPdf(bill.id, pdfFilename);
  }, [bill, pdfFilename]);

  useEffect(() => {
    if (!isPayOpen || !isPayable) return;
    const frameId = window.requestAnimationFrame(() => {
      const target = paySectionRef.current;
      if (!target) return;
      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      target.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [isPayOpen, isPayable]);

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

  return (
    <>
      <ErpSplitDetailShell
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
        subtitle={bill ? formatApBillHeaderSubtitle(bill) : undefined}
        headerActions={
          bill ? (
            <>
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                rounded="lg"
                disabled={submitting}
                onClick={() => setPrintOpen(true)}
                className="gap-1.5"
              >
                <Printer className="size-3.5" aria-hidden />
                <span>Print PDF</span>
              </ErpButton>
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
                onClick={togglePaySection}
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
      notFoundMessage="The requested AP Bill could not be found or is outside your current branch scope."
      errorMessage={feedback.errorMessage}
      onDismissError={() => feedback.setErrorMessage(null)}
      notice={feedback.notice}
      onDismissNotice={() => feedback.setNotice(null)}
      blockPayload={feedback.blockPayload}
      onDismissBlock={() => feedback.setBlockPayload(null)}
      onRetry={() => {
        void reload();
      }}
      topBand={
        bill?.trace ? (
          <ErpDocumentTraceWidget trace={bill.trace} variant="sheet" />
        ) : null
      }
      mainCanvas={
        bill ? (
          <ErpSplitFormCanvas>
            <ApBillDetailOverviewSection bill={bill} />

            {canPay && isPayable && !isSelfMaker ? (
              <ApBillPaySection
                bill={bill}
                open={isPayOpen}
                sectionRef={paySectionRef}
                branchAccounts={accounts}
                cashBankAccountId={cashBankAccountId}
                payAmount={payAmount}
                transferRef={transferRef}
                paymentProofFile={paymentProofFile}
                submitting={submitting}
                canRequestSettlement={canRequestSettlement}
                onCashBankAccountChange={setCashBankAccountId}
                onPayAmountChange={setPayAmount}
                onTransferRefChange={setTransferRef}
                onPaymentProofChange={setPaymentProofFile}
                onConfirmPay={confirmPay}
                onRequestSettlement={handleRequestEmergencySettlement}
                onClose={closePaySection}
              />
            ) : null}

            <ApBillThreeWayMatchSection
              bill={bill}
              isSelfMaker={isSelfMaker}
              isPendingVerification={isPendingVerification}
              isPayable={isPayable}
              canEscalateVerify={canEscalateVerify}
              canRequestSettlement={canRequestSettlement}
              submitting={submitting}
              onEscalateVerify={handleEscalateVerify}
              onRequestSettlement={handleRequestEmergencySettlement}
            />

            <ErpBillLineItemsSection
              lines={bill.lines}
              notes={bill.notes}
              notesTitle="Verification Notes"
            />
          </ErpSplitFormCanvas>
        ) : null
      }
      dossierRail={
        bill ? (
          <ApBillDetailSidebar
            bill={bill}
            subtotal={subtotal}
            taxAmount={taxAmount}
            outstanding={outstanding}
          />
        ) : null
      }
    />
      <ErpPrintPreviewModal
        open={printOpen}
        hasDocument={Boolean(bill)}
        documentKey={bill ? `ap-voucher:${bill.id}:${bill.status}:${bill.paid_amount}` : ""}
        filename={pdfFilename}
        ariaLabel="AP Payment Voucher PDF preview"
        documentNumber={bill?.bill_number ?? ""}
        title="AP Payment Voucher"
        subtitle={bill ? formatApBillHeaderSubtitle(bill) : ""}
        fetchPdfBlob={handleFetchPdfBlob}
        onDownloadPdf={handleDownloadPdf}
        downloadFallbackError="Failed to load AP Payment Voucher PDF."
        onClose={() => setPrintOpen(false)}
      />
    </>
  );
}
