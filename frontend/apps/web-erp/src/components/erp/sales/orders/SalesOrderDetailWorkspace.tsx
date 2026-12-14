"use client";

import { useRef } from "react";
import { formatSalesDocumentSubtitle } from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import { ErpDocumentTraceWidget } from "@/components/erp/shared/documents/ErpDocumentTraceWidget";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitDetailShell } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  SalesOrderDetailLinesSection,
  SalesOrderDetailOverviewSection,
  SalesOrderDetailSidebar,
} from "./SalesOrderDetailContent";
import { SalesOrderDetailHeaderActions } from "./SalesOrderDetailHeaderActions";
import { SalesOrderDetailModals } from "./SalesOrderDetailModals";
import { resolveSalesOrderBadgeTone } from "./salesOrderUtils";
import { useSalesOrderDetail } from "./useSalesOrderDetail";

export function SalesOrderDetailWorkspace({ soId }: { soId: string }) {
  const vm = useSalesOrderDetail(soId);
  const { order, feedback } = vm;
  const actionsTriggerRef = useRef<HTMLButtonElement | null>(null);

  return (
    <>
      <ErpSplitDetailShell
        backHref="/sales/orders"
        backLabel="Back to Sales Orders"
        icon="sales"
        title={order ? order.so_number : "Sales Order Details"}
        statusBadge={
          order ? (
            <ErpStatusBadge tone={resolveSalesOrderBadgeTone(order.status)}>
              {formatEnumLabel(order.status)}
            </ErpStatusBadge>
          ) : undefined
        }
        subtitle={order ? formatSalesDocumentSubtitle(order) : undefined}
        loading={vm.loading}
        notFound={vm.notFound}
        notFoundMessage="The requested Sales Order could not be found or is outside your current branch scope."
        notice={feedback.notice}
        errorMessage={feedback.errorMessage}
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        onRetry={() => void vm.reload()}
        headerActions={
          order ? (
            <SalesOrderDetailHeaderActions vm={vm} actionsTriggerRef={actionsTriggerRef} />
          ) : null
        }
        topBand={
          order?.trace ? (
            <ErpDocumentTraceWidget trace={order.trace} variant="sheet" />
          ) : null
        }
        mainCanvas={
          order ? (
            <ErpSplitFormCanvas>
              <SalesOrderDetailOverviewSection order={order} />
              <SalesOrderDetailLinesSection order={order} />
            </ErpSplitFormCanvas>
          ) : null
        }
        dossierRail={
          order ? (
            <SalesOrderDetailSidebar
              order={order}
              subtotal={vm.subtotal}
              taxAmount={vm.taxAmount}
            />
          ) : null
        }
      />

      <SalesOrderDetailModals vm={vm} actionsTriggerRef={actionsTriggerRef} />
    </>
  );
}
