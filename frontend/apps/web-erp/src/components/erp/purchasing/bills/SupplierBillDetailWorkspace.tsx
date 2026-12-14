"use client";

import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { formatPurchasingDocumentSubtitle } from "@/components/erp/purchasing/shared/PurchasingDetailBlocks";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { SupplierBillAttachmentCard } from "./SupplierBillAttachmentCard";
import {
  SupplierBillDetailLinesSection,
  SupplierBillDetailOverviewSection,
  SupplierBillDetailSidebar,
} from "./SupplierBillDetailContent";
import { SupplierBillDetailHeaderActions } from "./SupplierBillDetailHeaderActions";
import { SupplierBillDetailModals } from "./SupplierBillDetailModals";
import { resolveSupplierBillBadgeTone } from "./supplierBillsWorkspaceUtils";
import { useSupplierBillDetail } from "./useSupplierBillDetail";

interface SupplierBillDetailWorkspaceProps {
  billId: string;
}

export function SupplierBillDetailWorkspace({ billId }: SupplierBillDetailWorkspaceProps) {
  const { context } = useWorkspaceContext();
  const state = useSupplierBillDetail(billId);
  const {
    feedback,
    bill,
    notFound,
    loading,
    reload,
    submitting,
    canMutate,
    subtotal,
    taxAmount,
    outstanding,
    downloadingAttachment,
    handleUploadAttachment,
    handleDownloadAttachment,
  } = state;

  const canOpenFinanceAp = hasWorkspacePermission(
    context,
    "finance.view",
    "finance.journal_create",
    "finance.reconcile_bank",
  );
  const apHandoff: { label: string; variant: "primary" | "secondary" } | null =
    bill && canOpenFinanceAp && !["DRAFT", "CANCELLED", "REJECTED"].includes(bill.status)
      ? bill.status === "SUBMITTED" || bill.status === "PENDING_VERIFICATION"
        ? { label: "Verify 3-Way Match", variant: "primary" }
        : bill.status === "PAID"
          ? { label: "Open in Finance AP", variant: "secondary" }
          : { label: "Open in Finance AP", variant: "primary" }
      : null;

  return (
    <>
      <ErpSplitDetailShell
        backHref="/purchasing/bills"
        backLabel="Back to Supplier Bills"
        icon="finance"
        title={bill ? bill.bill_number : "Supplier Bill Details"}
        statusBadge={
          bill ? (
            <ErpStatusBadge tone={resolveSupplierBillBadgeTone(bill.status)}>
              {formatEnumLabel(bill.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={bill ? formatPurchasingDocumentSubtitle(bill) : undefined}
        headerActions={<SupplierBillDetailHeaderActions state={state} apHandoff={apHandoff} />}
        loading={loading}
        notFound={notFound}
        notFoundMessage="The requested Supplier Bill could not be found or is outside your current branch scope."
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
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
              <SupplierBillDetailOverviewSection bill={bill} />
              <SupplierBillDetailLinesSection bill={bill} />
              <SupplierBillAttachmentCard
                bill={bill}
                canUpload={canMutate}
                uploading={submitting}
                downloading={downloadingAttachment}
                onUpload={(file) => void handleUploadAttachment(file)}
                onDownload={() => void handleDownloadAttachment()}
              />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          bill ? (
            <SupplierBillDetailSidebar
              bill={bill}
              subtotal={subtotal}
              taxAmount={taxAmount}
              outstanding={outstanding}
            />
          ) : null
        }
      />

      <SupplierBillDetailModals state={state} />
    </>
  );
}
