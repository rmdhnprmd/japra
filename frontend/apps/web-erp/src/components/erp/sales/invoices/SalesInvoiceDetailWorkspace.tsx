"use client";

import { Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatSalesDocumentSubtitle } from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import {
  SalesInvoiceCreditApplicationsSection,
  SalesInvoiceDetailLinesSection,
  SalesInvoiceDetailOverviewSection,
  SalesInvoiceDetailSidebar,
  SalesInvoiceReceiptsSection,
  SalesInvoiceVerifySection,
} from "./SalesInvoiceDetailContent";
import { SalesInvoiceDetailHeaderActions } from "./SalesInvoiceDetailHeaderActions";
import { SalesInvoiceDetailModals } from "./SalesInvoiceDetailModals";
import { resolveSalesInvoiceBadgeTone } from "./salesInvoiceUtils";
import { useSalesInvoiceDetail } from "./useSalesInvoiceDetail";

export function SalesInvoiceDetailWorkspace({
  invoiceId,
}: {
  invoiceId: string;
}) {
  const vm = useSalesInvoiceDetail(invoiceId);
  const { invoice, feedback } = vm;
  const verifySectionRef = useRef<HTMLElement | null>(null);
  const actionsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [escalateModalOpen, setEscalateModalOpen] = useState(false);
  const [escalateFromMenu, setEscalateFromMenu] = useState(false);

  const canEscalateAr =
    vm.canCreateInvoice ||
    vm.canVerifyAr ||
    canOperationalMutate(
      vm.context,
      "sales.create_invoice",
      "sales.verify_ar",
      "approvals.approve_level1",
    );

  function openEscalateModal(fromMenu = false) {
    if (!invoice) return;
    if (!vm.cashBankAccountId && vm.accounts[0]) {
      vm.setCashBankAccountId(vm.accounts[0].id);
    }
    if (!vm.transferRef.trim()) {
      vm.setTransferRef(`AR-REQ-${invoice.invoice_number}`);
    }
    setEscalateFromMenu(fromMenu);
    setEscalateModalOpen(true);
  }

  async function handleConfirmEscalation(allowOverpayment = false) {
    await vm.handleRequestEscalation(allowOverpayment);
    setEscalateModalOpen(false);
  }

  useEffect(() => {
    if (!vm.showVerifyPanel || !vm.isVerifiable) return;
    const frameId = window.requestAnimationFrame(() => {
      const target = verifySectionRef.current;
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
  }, [vm.showVerifyPanel, vm.isVerifiable]);

  return (
    <>
      <ErpSplitDetailShell
        backHref="/sales/invoices"
        backLabel="Back to Sales Invoices"
        icon="sales"
        title={invoice ? invoice.invoice_number : "Sales Invoice Details"}
        statusBadge={
          invoice ? (
            <ErpStatusBadge tone={resolveSalesInvoiceBadgeTone(invoice.status)}>
              {formatEnumLabel(invoice.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={invoice ? formatSalesDocumentSubtitle(invoice) : undefined}
        loading={vm.loading}
        notFound={vm.notFound}
        notFoundMessage="The requested Sales Invoice could not be found or is outside your current branch scope."
        notice={feedback.notice}
        onDismissNotice={() => feedback.setNotice(null)}
        errorMessage={feedback.errorMessage}
        onDismissError={() => feedback.setErrorMessage(null)}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        headerActions={
          <SalesInvoiceDetailHeaderActions
            vm={vm}
            canEscalateAr={canEscalateAr}
            actionsTriggerRef={actionsTriggerRef}
            onOpenEscalateModal={openEscalateModal}
          />
        }
        topBand={
          invoice?.trace ? (
            <ErpDocumentTraceWidget trace={invoice.trace} variant="sheet" />
          ) : null
        }
        mainCanvas={
          invoice ? (
            <ErpSplitFormCanvas>
              <SalesInvoiceDetailOverviewSection invoice={invoice} />
              {vm.isVerifiable &&
              vm.canVerifyAr &&
              (invoice.customer_available_credit ?? 0) > 0 ? (
                <ErpCallout
                  tone="success"
                  icon={<Wallet className="mt-0.5 size-4 shrink-0" aria-hidden />}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold">
                        Customer Credit Available (2115):{" "}
                        <span className="font-mono tabular-nums">
                          {formatIdr(invoice.customer_available_credit ?? 0)}
                        </span>
                      </p>
                      <p className="mt-0.5 text-muted">
                        This customer has unused credit in this branch that can offset{" "}
                        {invoice.invoice_number} without cash transfer.
                      </p>
                    </div>
                    <ErpButton
                      type="button"
                      variant="primary"
                      size="sm"
                      rounded="lg"
                      disabled={vm.submitting}
                      onClick={() => vm.setApplyCreditModalOpen(true)}
                    >
                      Apply Customer Credit
                    </ErpButton>
                  </div>
                </ErpCallout>
              ) : null}
              {vm.isVerifiable ? (
                <SalesInvoiceVerifySection
                  invoiceId={invoice.id}
                  open={vm.showVerifyPanel}
                  sectionRef={verifySectionRef}
                  accounts={vm.accounts}
                  cashBankAccountId={vm.cashBankAccountId}
                  payAmount={vm.payAmount}
                  transferRef={vm.transferRef}
                  maxAmount={invoice.remaining_balance}
                  pendingCreditNotesAmount={invoice.pending_credit_notes_amount}
                  pendingCreditNotesCount={invoice.pending_credit_notes_count}
                  isSelfMaker={vm.isSelfMaker}
                  submitting={vm.submitting}
                  onAccountChange={vm.setCashBankAccountId}
                  onAmountChange={vm.setPayAmount}
                  onTransferRefChange={vm.setTransferRef}
                  paymentProofFile={vm.paymentProofFile}
                  onPaymentProofChange={vm.setPaymentProofFile}
                  onConfirm={(allowOverpayment) => void vm.handleVerifyAr(Boolean(allowOverpayment))}
                  onRequestEscalation={() => openEscalateModal()}
                  onClose={() => vm.setShowVerifyPanel(false)}
                />
              ) : null}
              <SalesInvoiceDetailLinesSection invoice={invoice} />
              <SalesInvoiceReceiptsSection
                invoice={invoice}
                onDownloadError={(msg) => feedback.setErrorMessage(msg)}
              />
              <SalesInvoiceCreditApplicationsSection invoice={invoice} />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          invoice ? (
            <SalesInvoiceDetailSidebar
              invoice={invoice}
              subtotal={vm.subtotal}
              taxAmount={vm.taxAmount}
            />
          ) : null
        }
      />

      <SalesInvoiceDetailModals
        vm={vm}
        actionsTriggerRef={actionsTriggerRef}
        escalateModalOpen={escalateModalOpen}
        escalateFromMenu={escalateFromMenu}
        onCloseEscalateModal={() => setEscalateModalOpen(false)}
        onConfirmEscalation={(allowOverpayment) => void handleConfirmEscalation(allowOverpayment)}
      />
    </>
  );
}
