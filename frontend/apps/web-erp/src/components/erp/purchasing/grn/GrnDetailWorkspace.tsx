"use client";

import { Download, Printer, Receipt, RotateCcw } from "lucide-react";
import { formatPurchasingDocumentSubtitle } from "@/components/erp/purchasing/shared/PurchasingDetailBlocks";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  GrnDetailLinesSection,
  GrnDetailOverviewSection,
  GrnDetailSidebar,
} from "./GrnDetailContent";
import { GrnPrintModal } from "./GrnPrintModal";
import { GrnReverseModal } from "./GrnReverseModal";
import { useGrnDetail } from "./useGrnDetail";

interface GrnDetailWorkspaceProps {
  grnId: string;
}

export function GrnDetailWorkspace({ grnId }: GrnDetailWorkspaceProps) {
  const {
    grn,
    loading,
    notFound,
    reload,
    feedback,
    submitting,
    modalError,
    setModalError,
    reverseTarget,
    printTarget,
    canMutate,
    canCreateBill,
    downloadingPdf,
    handleDownloadPdf,
    totals,
    handleReverse,
  } = useGrnDetail(grnId);

  const overflowActions: ErpRowActionItem[] = grn
    ? [
        {
          id: "print",
          label: "Print / PDF",
          icon: Printer,
          disabled: submitting,
          onSelect: () => printTarget.openWith(grn),
        },
        {
          id: "download-pdf",
          label: downloadingPdf ? "Downloading PDF..." : "Download PDF",
          icon: Download,
          disabled: submitting || downloadingPdf,
          onSelect: () => void handleDownloadPdf(grn),
        },
        ...(canMutate && grn.status === "POSTED"
          ? [
              {
                id: "reverse",
                label: "Reverse GRN",
                icon: RotateCcw,
                tone: "danger" as const,
                disabled: submitting,
                onSelect: () => {
                  setModalError(null);
                  reverseTarget.openWith(grn);
                },
              },
            ]
          : []),
      ]
    : [];

  return (
    <>
      <ErpSplitDetailShell
        backHref="/purchasing/grn"
        backLabel="Back to GRNs"
        icon="inventory"
        title={grn ? grn.grn_number : "GRN Details"}
        statusBadge={
          grn ? (
            <ErpStatusBadge tone={resolveErpStatusTone(grn.status, { REVERSED: "danger" })}>
              {formatEnumLabel(grn.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={grn ? formatPurchasingDocumentSubtitle(grn) : undefined}
        headerActions={
          grn ? (
            <>
              {canCreateBill && grn.status === "POSTED" ? (
                <ErpLinkButton
                  href={`/purchasing/bills/create?po_id=${grn.purchase_order_id}`}
                  variant="primary"
                  size="sm"
                  rounded="lg"
                  className="gap-1.5"
                >
                  <Receipt className="size-3.5" aria-hidden />
                  <span>Create Supplier Bill</span>
                </ErpLinkButton>
              ) : null}
              {overflowActions.length > 0 ? (
                <ErpRowActionMenu
                  ariaLabel={`Actions for GRN ${grn.grn_number}`}
                  items={overflowActions}
                  disabled={submitting}
                />
              ) : null}
            </>
          ) : null
        }
        loading={loading}
        notFound={notFound}
        notFoundMessage="The requested Goods Received Note could not be found or is outside your current branch scope."
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void reload()}
        topBand={
          grn?.trace ? (
            <ErpDocumentTraceWidget trace={grn.trace} variant="sheet" />
          ) : null
        }
        mainCanvas={
          grn ? (
            <ErpSplitFormCanvas>
              <GrnDetailOverviewSection grn={grn} />
              <GrnDetailLinesSection grn={grn} totals={totals} />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          grn ? <GrnDetailSidebar grn={grn} totals={totals} /> : null
        }
      />

      <GrnReverseModal
        open={reverseTarget.open}
        grn={reverseTarget.target}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          reverseTarget.close();
        }}
        onExited={reverseTarget.clear}
        onConfirm={handleReverse}
      />

      <GrnPrintModal
        open={printTarget.open}
        grn={printTarget.target}
        onClose={printTarget.close}
        onExited={printTarget.clear}
      />
    </>
  );
}
