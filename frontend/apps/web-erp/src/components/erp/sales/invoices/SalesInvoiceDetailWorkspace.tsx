"use client";

import { Ban, CheckCircle2, FileCheck2, Printer, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { formatSalesDocumentSubtitle } from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import {
  buildSalesInvoiceCancelSummary,
  SalesDraftCancelModal,
} from "@/components/erp/sales/shared/SalesDraftCancelModal";
import { ErpDocumentDetailShell } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpRowActionMenu, type ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  buildSalesInvoiceMetaItems,
  SalesInvoiceDetailLinesCard,
  SalesInvoiceDetailSidebar,
  SalesInvoiceVerifyPanel,
} from "./SalesInvoiceDetailContent";
import { SalesInvoicePrintModal } from "./SalesInvoicePrintModal";
import { useSalesInvoiceDetail } from "./useSalesInvoiceDetail";

export function SalesInvoiceDetailWorkspace({ invoiceId }: { invoiceId: string }) {
  const router = useRouter();
  const vm = useSalesInvoiceDetail(invoiceId);
  const { invoice, feedback } = vm;

  const overflowActions: ErpRowActionItem[] = [];
  if (invoice) {
    overflowActions.push({
      id: "print",
      label: "Print / PDF",
      icon: Printer,
      disabled: vm.submitting,
      onSelect: () => vm.printTarget.openWith(invoice),
    });
    if (vm.canCreateInvoice && vm.isDraft) {
      overflowActions.push({
        id: "cancel-draft",
        label: "Cancel Draft",
        icon: Ban,
        tone: "danger",
        disabled: vm.submitting,
        onSelect: vm.openCancelModal,
      });
    }
    if (vm.canCreateCreditNote && invoice.status !== "VOIDED" && invoice.status !== "DRAFT") {
      overflowActions.push({
        id: "create-cn",
        label: "Create Credit Note",
        icon: RotateCcw,
        onSelect: () => router.push(`/sales/credit-notes/create?invoice_id=${invoice.id}`),
      });
    }
  }

  return (
    <>
      <ErpDocumentDetailShell
        backHref="/sales/invoices"
        backLabel="Back to Sales Invoices"
        icon="sales"
        title={invoice ? invoice.invoice_number : "Sales Invoice Details"}
        statusBadge={
          invoice ? (
            <ErpStatusBadge tone={invoice.status === "VOIDED" ? "danger" : "neutral"}>
              {formatEnumLabel(invoice.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={invoice ? formatSalesDocumentSubtitle(invoice) : undefined}
        loading={vm.loading}
        notFound={vm.notFound}
        notice={feedback.notice}
        errorMessage={feedback.errorMessage}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        headerActions={
          invoice ? (
            <>
              {vm.canCreateInvoice && vm.isDraft ? (
                <ErpButton
                  type="button"
                  variant="primary"
                  size="sm"
                  rounded="lg"
                  disabled={vm.submitting}
                  className="gap-1.5"
                  onClick={() => void vm.handleIssueInvoice()}
                >
                  <FileCheck2 className="size-3.5" aria-hidden />
                  <span>{vm.submitting ? "Issuing..." : "Issue Invoice"}</span>
                </ErpButton>
              ) : null}
              {vm.canVerifyAr && vm.isVerifiable ? (
                <ErpButton
                  type="button"
                  variant="primary"
                  size="sm"
                  rounded="lg"
                  disabled={vm.submitting}
                  className="gap-1.5"
                  onClick={() => vm.setShowVerifyPanel((prev) => !prev)}
                >
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  <span>{vm.showVerifyPanel ? "Hide AR Form" : "Verify AR"}</span>
                </ErpButton>
              ) : null}
              {overflowActions.length > 0 ? (
                <ErpRowActionMenu
                  ariaLabel={`Actions for invoice ${invoice.invoice_number}`}
                  items={overflowActions}
                  disabled={vm.submitting}
                />
              ) : null}
            </>
          ) : null
        }
        traceSlot={invoice?.trace ? <ErpDocumentTraceWidget trace={invoice.trace} /> : null}
        metadataItems={buildSalesInvoiceMetaItems(invoice)}
        sidebar={
          invoice ? (
            <SalesInvoiceDetailSidebar
              invoice={invoice}
              subtotal={vm.subtotal}
              taxAmount={vm.taxAmount}
            />
          ) : null
        }
      >
        {invoice ? (
          <>
            {vm.showVerifyPanel && vm.isVerifiable ? (
              <SalesInvoiceVerifyPanel
                accounts={vm.accounts}
                cashBankAccountId={vm.cashBankAccountId}
                payAmount={vm.payAmount}
                transferRef={vm.transferRef}
                submitting={vm.submitting}
                onAccountChange={vm.setCashBankAccountId}
                onAmountChange={vm.setPayAmount}
                onTransferRefChange={vm.setTransferRef}
                onConfirm={() => void vm.handleVerifyAr()}
                onRequestEscalation={() => void vm.handleRequestEscalation()}
              />
            ) : null}
            <SalesInvoiceDetailLinesCard invoice={invoice} />
          </>
        ) : null}
      </ErpDocumentDetailShell>

      <SalesInvoicePrintModal
        open={vm.printTarget.open}
        invoice={vm.printTarget.target}
        onClose={vm.printTarget.close}
        onExited={vm.printTarget.clear}
      />

      <SalesDraftCancelModal
        open={vm.cancelModalOpen}
        summary={buildSalesInvoiceCancelSummary(invoice)}
        submitting={vm.submitting}
        errorMessage={vm.cancelError}
        onClose={vm.closeCancelModal}
        onConfirm={vm.handleCancelInvoice}
      />
    </>
  );
}
