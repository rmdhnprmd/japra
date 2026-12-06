"use client";

import {
  ArrowRightLeft,
  Ban,
  CheckCircle2,
  FileText,
  Mail,
  MessageCircle,
  Pencil,
  Printer,
  Send,
} from "lucide-react";
import { formatSalesDocumentSubtitle } from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpRowActionMenu, type ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  QuotationDetailLinesSection,
  QuotationDetailOverviewSection,
  QuotationDetailSidebar,
  resolveQuotationStatusTone,
} from "./QuotationDetailContent";
import { QuotationDetailModals } from "./QuotationDetailModals";
import { useQuotationDetail } from "./useQuotationDetail";

export function QuotationDetailWorkspace({ quotationId }: { quotationId: string }) {
  const vm = useQuotationDetail(quotationId);
  const { quotation, feedback } = vm;

  const canConvert =
    vm.canMutate &&
    quotation &&
    !quotation.converted_sales_order_id &&
    (quotation.status === "DRAFT" || quotation.status === "SENT" || quotation.status === "ACCEPTED");

  const overflowActions: ErpRowActionItem[] = [];
  if (quotation) {
    overflowActions.push({
      id: "print",
      label: "Print / PDF",
      icon: Printer,
      disabled: vm.submitting,
      onSelect: () => vm.printTarget.openWith(quotation),
    });
    if (vm.canMutate) {
      overflowActions.push(
        {
          id: "email",
          label: "Send Email",
          icon: Mail,
          disabled: vm.submitting,
          onSelect: () => {
            vm.setModalError(null);
            vm.emailTarget.openWith(quotation);
          },
        },
        {
          id: "whatsapp",
          label: "Send WhatsApp",
          icon: MessageCircle,
          disabled: vm.submitting,
          onSelect: () => {
            vm.setModalError(null);
            vm.whatsappTarget.openWith(quotation);
          },
        },
      );
      if (quotation.status === "DRAFT") {
        overflowActions.push(
          {
            id: "edit",
            label: "Edit Draft",
            icon: Pencil,
            disabled: vm.submitting,
            onSelect: () => {
              vm.setModalError(null);
              vm.editTarget.openWith(quotation);
            },
          },
          {
            id: "mark-sent",
            label: "Mark Sent",
            icon: Send,
            disabled: vm.submitting,
            onSelect: () => void vm.handleUpdateStatus("SENT"),
          },
          {
            id: "cancel",
            label: "Cancel Draft",
            icon: Ban,
            tone: "danger",
            disabled: vm.submitting,
            onSelect: () => {
              vm.setModalError(null);
              vm.cancelTarget.openWith(quotation);
            },
          },
        );
      }
      if (quotation.status === "SENT") {
        overflowActions.push({
          id: "mark-accepted",
          label: "Mark Accepted",
          icon: CheckCircle2,
          disabled: vm.submitting,
          onSelect: () => void vm.handleUpdateStatus("ACCEPTED"),
        });
      }
    }
  }

  return (
    <>
      <ErpSplitDetailShell
        backHref="/sales/quotations"
        backLabel="Back to Quotations"
        icon="sales"
        title={quotation ? quotation.quotation_number : "Sales Quotation Details"}
        statusBadge={
          quotation ? (
            <ErpStatusBadge tone={resolveQuotationStatusTone(quotation.status)}>
              {formatEnumLabel(quotation.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={quotation ? formatSalesDocumentSubtitle(quotation) : undefined}
        loading={vm.loading}
        notFound={vm.notFound}
        notFoundMessage="The requested Sales Quotation could not be found or is outside your current branch scope."
        notice={feedback.notice}
        errorMessage={feedback.errorMessage}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        headerActions={
          quotation ? (
            <>
              {canConvert ? (
                <ErpButton
                  type="button"
                  variant="primary"
                  size="sm"
                  rounded="lg"
                  disabled={vm.submitting}
                  className="gap-1.5"
                  onClick={() => {
                    vm.setModalError(null);
                    vm.convertTarget.openWith(quotation);
                  }}
                >
                  <ArrowRightLeft className="size-3.5" aria-hidden />
                  <span>Convert to SO</span>
                </ErpButton>
              ) : quotation.converted_sales_order_id ? (
                <ErpLinkButton
                  href={`/sales/orders/${quotation.converted_sales_order_id}`}
                  variant="primary"
                  size="sm"
                  rounded="lg"
                  className="gap-1.5"
                >
                  <FileText className="size-3.5" aria-hidden />
                  <span>Open Sales Order</span>
                </ErpLinkButton>
              ) : null}
              {overflowActions.length > 0 ? (
                <ErpRowActionMenu
                  ariaLabel={`Actions for quotation ${quotation.quotation_number}`}
                  items={overflowActions}
                  disabled={vm.submitting}
                />
              ) : null}
            </>
          ) : null
        }
        topBand={
          quotation?.trace ? (
            <ErpDocumentTraceWidget trace={quotation.trace} variant="sheet" />
          ) : null
        }
        mainCanvas={
          quotation ? (
            <ErpSplitFormCanvas>
              <QuotationDetailOverviewSection quotation={quotation} />
              <QuotationDetailLinesSection quotation={quotation} />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          quotation ? (
            <QuotationDetailSidebar
              quotation={quotation}
              subtotal={vm.subtotal}
              discountTotal={vm.discountTotal}
              taxAmount={vm.taxAmount}
            />
          ) : null
        }
      />

      <QuotationDetailModals vm={vm} />
    </>
  );
}
