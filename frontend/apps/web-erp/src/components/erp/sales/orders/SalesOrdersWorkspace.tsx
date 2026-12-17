"use client";

import { useRouter } from "next/navigation";
import { SalesOrderEditModal } from "@/components/erp/sales/orders/SalesOrderEditModal";
import { SalesOrderPrintModal } from "@/components/erp/sales/orders/SalesOrderPrintModal";
import { SalesOrdersList } from "@/components/erp/sales/orders/SalesOrdersList";
import {
  useSalesOrdersWorkspace,
  type SalesOrderStatusFilter,
} from "@/components/erp/sales/orders/useSalesOrdersWorkspace";
import {
  buildSalesOrderCancelSummary,
  SalesDraftCancelModal,
} from "@/components/erp/sales/shared/SalesDraftCancelModal";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

function SalesOrdersWorkspaceContent() {
  const router = useRouter();
  const ws = useSalesOrdersWorkspace();
  const { feedback, filter } = ws;

  return (
    <ErpListWorkspaceShell<SalesOrderStatusFilter>
      title="Sales Orders (SO)"
      description="Reserve available branch inventory, check customer credit limits, and trigger Approval Inbox for Credit/Special-Discount orders."
      search={{
        id: "sales-order-search",
        name: "sales_order_search",
        ariaLabel: "Filter sales orders by SO number, customer, PIC, location, branch, creator, or SKU",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter SO / customer / SKU...",
        containerClassName: "sm:w-48",
      }}
      createAction={{
        href: "/sales/orders/create",
        label: "Sales Order",
        visible: ws.canMutate,
      }}
      refreshAction={{
        refreshing: ws.loading,
        disabled: ws.loading || ws.submitting,
        onClick: () => void ws.reload(),
        ariaLabel: "Refresh sales orders",
      }}
      exportAction={{
        exporting: ws.exportingCsv,
        disabled: ws.loading || ws.exportingCsv,
        onClick: () => void ws.handleExportCsv(),
      }}
      actionsPlacement="sheet"
      subNav={<SalesSubNav />}
      tabs={{
        ariaLabel: "Filter Sales Orders by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      redirectBanner={ws.redirectBanner}
      loading={ws.loading}
      loadingMessage="Loading Sales Orders..."
      pagination={{
        pagination: filter.paginationMeta,
        onPageChange: filter.setPage,
        onPerPageChange: filter.setPerPage,
        disabled: ws.loading || ws.submitting,
      }}
      overlays={
        <>
          <SalesOrderEditModal
            open={ws.editTarget.open}
            order={ws.editTarget.target}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.editTarget.close();
            }}
            onExited={ws.editTarget.clear}
            onSave={ws.handleUpdateDraft}
          />

          <SalesDraftCancelModal
            open={ws.cancelTarget.open}
            summary={buildSalesOrderCancelSummary(ws.cancelTarget.target)}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.cancelTarget.close();
            }}
            onExited={ws.cancelTarget.clear}
            onConfirm={ws.handleCancelDraft}
          />

          <SalesOrderPrintModal
            open={ws.printTarget.open}
            order={ws.printTarget.target}
            onClose={ws.printTarget.close}
            onExited={ws.printTarget.clear}
          />
        </>
      }
    >
      <SalesOrdersList
        orders={ws.orders}
        isFiltered={filter.isFiltered}
        sort={{
          sortKey: filter.sortKey,
          sortDir: filter.sortDir,
          onToggleSort: filter.toggleSort,
        }}
        canMutate={ws.canMutate}
        canDispatch={ws.canDispatch}
        canCreateInvoice={ws.canCreateInvoice}
        canVerifyAr={ws.canVerifyAr}
        submitting={ws.submitting}
        downloadingId={ws.downloadingId}
        overridePendingSoId={ws.overridePendingSoId}
        onEditOrder={(so) => {
          ws.setModalError(null);
          ws.editTarget.openWith(so);
        }}
        onCancelOrder={(so) => {
          ws.setModalError(null);
          ws.cancelTarget.openWith(so);
        }}
        onPrintOrder={(so) => ws.printTarget.openWith(so)}
        onDownloadPdf={(so) => void ws.handleDownloadPdf(so)}
        onSubmitOrder={ws.handleSubmitOrder}
        onDispatchDo={(so) =>
          router.push(`/inventory/movements/delivery-orders/create?so_id=${so.id}`)
        }
        onCreateInvoice={(so) =>
          router.push(`/sales/invoices/create?so_id=${so.id}`)
        }
        onRecordDeposit={(so) =>
          router.push(
            `/sales/receipts/create?customer_id=${so.customer_id}&so_id=${so.id}&mode=deposit`,
          )
        }
      />
    </ErpListWorkspaceShell>
  );
}

export function SalesOrdersWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Sales Orders...">
      <SalesOrdersWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
