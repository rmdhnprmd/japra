"use client";

import { useRouter } from "next/navigation";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { PurchaseOrderWorkspaceModals } from "./PurchaseOrderWorkspaceModals";
import { PurchaseOrdersList } from "./PurchaseOrdersList";
import { PurchaseOrdersSummaryStrip } from "./PurchaseOrdersSummaryStrip";
import { PurchasingSubNav } from "../PurchasingSubNav";
import {
  usePurchaseOrdersWorkspace,
  type PoStatusFilter,
} from "./usePurchaseOrdersWorkspace";

function PurchaseOrdersWorkspaceContent() {
  const router = useRouter();
  const ws = usePurchaseOrdersWorkspace();
  const { feedback, filter } = ws;

  return (
    <ErpListWorkspaceShell<PoStatusFilter>
      title="Purchase Orders"
      description="Draft supplier orders, route through multi-tier Approval Inbox, and track receiving progress."
      search={{
        id: "po-search",
        name: "po_search",
        ariaLabel: "Filter purchase orders by PO number, supplier, PIC, or SKU",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter PO / supplier / PIC / SKU...",
      }}
      createAction={{
        href: "/purchasing/orders/create",
        label: "Purchase Order",
        visible: ws.canMutate,
      }}
      refreshAction={{
        refreshing: ws.loading,
        disabled: ws.loading || ws.submitting,
        onClick: () => void ws.reload(),
        ariaLabel: "Refresh purchase orders",
      }}
      exportAction={{
        exporting: ws.exportingCsv,
        disabled: ws.loading || ws.exportingCsv,
        onClick: () => void ws.handleExportCsv(),
      }}
      actionsPlacement="sheet"
      subNav={<PurchasingSubNav />}
      tabs={{
        ariaLabel: "Filter Purchase Orders by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      redirectBanner={ws.redirectBanner}
      beforeContent={
        !ws.loading && ws.summary && ws.summary.total_count > 0 ? (
          <PurchaseOrdersSummaryStrip summary={ws.summary} />
        ) : undefined
      }
      loading={ws.loading}
      loadingMessage="Loading Purchase Orders..."
      pagination={{
        pagination: filter.paginationMeta,
        onPageChange: filter.setPage,
        onPerPageChange: filter.setPerPage,
        disabled: ws.loading || ws.submitting,
      }}
      overlays={<PurchaseOrderWorkspaceModals ws={ws} />}
    >
      <PurchaseOrdersList
        orders={ws.orders}
        isFiltered={filter.isFiltered}
        sort={{
          sortKey: filter.sortKey,
          sortDir: filter.sortDir,
          onToggleSort: filter.toggleSort,
        }}
        canSubmit={ws.canMutate}
        submitting={ws.submitting}
        downloadingPdf={ws.downloadingPdf}
        onEditPo={(po) => {
          ws.setModalError(null);
          ws.editTarget.openWith(po);
        }}
        onCancelPo={(po) => {
          ws.setModalError(null);
          ws.cancelTarget.openWith(po);
        }}
        onClosePo={(po) => {
          ws.setModalError(null);
          ws.closeTarget.openWith(po);
        }}
        onPrintPo={(po) => ws.printTarget.openWith(po)}
        onDownloadPdfPo={(po) => void ws.handleDownloadPdf(po)}
        onDuplicatePo={(po) => router.push(`/purchasing/orders/create?duplicate_from=${po.id}`)}
        onCreateBillPo={(po) => router.push(`/purchasing/bills/create?po_id=${po.id}`)}
        onWhatsappPo={(po) => {
          ws.setModalError(null);
          ws.whatsappTarget.openWith(po);
        }}
        onEmailPo={(po) => {
          ws.setModalError(null);
          ws.emailTarget.openWith(po);
        }}
        onSubmitPo={ws.handleSubmit}
      />
    </ErpListWorkspaceShell>
  );
}

export function PurchaseOrdersWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Purchase Orders...">
      <PurchaseOrdersWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
