"use client";

import { formatPurchasingDocumentSubtitle } from "@/components/erp/purchasing/shared/PurchasingDetailBlocks";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  PurchaseOrderDetailLinesSection,
  PurchaseOrderDetailOverviewSection,
  PurchaseOrderDetailSidebar,
} from "./PurchaseOrderDetailContent";
import { PurchaseOrderDetailHeaderActions } from "./PurchaseOrderDetailHeaderActions";
import { PurchaseOrderDetailModals } from "./PurchaseOrderDetailModals";
import { resolvePurchaseOrderBadgeTone } from "./purchaseOrdersWorkspaceUtils";
import { usePurchaseOrderDetail } from "./usePurchaseOrderDetail";

interface PurchaseOrderDetailWorkspaceProps {
  poId: string;
}

export function PurchaseOrderDetailWorkspace({ poId }: PurchaseOrderDetailWorkspaceProps) {
  const state = usePurchaseOrderDetail(poId);
  const { order, feedback } = state;

  return (
    <>
      <ErpSplitDetailShell
        backHref="/purchasing/orders"
        backLabel="Back to Purchase Orders"
        icon="purchasing"
        title={order ? order.po_number : "Purchase Order Details"}
        statusBadge={
          order ? (
            <ErpStatusBadge tone={resolvePurchaseOrderBadgeTone(order.status)}>
              {formatEnumLabel(order.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={order ? formatPurchasingDocumentSubtitle(order) : undefined}
        loading={state.loading}
        notFound={state.notFound}
        notFoundMessage="The requested Purchase Order could not be found or is outside your current branch scope."
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void state.reload()}
        headerActions={<PurchaseOrderDetailHeaderActions state={state} />}
        topBand={
          order?.trace ? (
            <ErpDocumentTraceWidget trace={order.trace} variant="sheet" />
          ) : null
        }
        mainCanvas={
          order ? (
            <ErpSplitFormCanvas>
              <PurchaseOrderDetailOverviewSection order={order} />
              <PurchaseOrderDetailLinesSection order={order} />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          order ? (
            <PurchaseOrderDetailSidebar
              order={order}
              subtotal={state.subtotal}
              taxAmount={state.taxAmount}
            />
          ) : null
        }
      />

      <PurchaseOrderDetailModals state={state} />
    </>
  );
}
