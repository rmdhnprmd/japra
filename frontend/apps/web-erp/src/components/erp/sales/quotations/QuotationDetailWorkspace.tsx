"use client";

import { useRef } from "react";
import { formatSalesDocumentSubtitle } from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  QuotationDetailLinesSection,
  QuotationDetailOverviewSection,
  QuotationDetailSidebar,
  resolveQuotationStatusTone,
} from "./QuotationDetailContent";
import { QuotationDetailHeaderActions } from "./QuotationDetailHeaderActions";
import { QuotationDetailModals } from "./QuotationDetailModals";
import { resolveQuotationDisplayStatus } from "./quotationsWorkspaceUtils";
import { useQuotationDetail } from "./useQuotationDetail";

export function QuotationDetailWorkspace({ quotationId }: { quotationId: string }) {
  const vm = useQuotationDetail(quotationId);
  const { quotation, feedback } = vm;
  const actionsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const displayStatus = quotation ? resolveQuotationDisplayStatus(quotation) : null;

  return (
    <>
      <ErpSplitDetailShell
        backHref="/sales/quotations"
        backLabel="Back to Quotations"
        icon="sales"
        title={quotation ? quotation.quotation_number : "Sales Quotation Details"}
        statusBadge={
          displayStatus ? (
            <ErpStatusBadge tone={resolveQuotationStatusTone(displayStatus)}>
              {formatEnumLabel(displayStatus)}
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
            <QuotationDetailHeaderActions vm={vm} actionsTriggerRef={actionsTriggerRef} />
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

      <QuotationDetailModals vm={vm} actionsTriggerRef={actionsTriggerRef} />
    </>
  );
}
