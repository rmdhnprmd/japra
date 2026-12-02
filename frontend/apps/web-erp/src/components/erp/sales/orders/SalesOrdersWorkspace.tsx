"use client";

import { SalesOrderEditModal } from "@/components/erp/sales/orders/SalesOrderEditModal";
import { SalesOrdersList } from "@/components/erp/sales/orders/SalesOrdersList";
import {
  useSalesOrdersWorkspace,
  type SalesOrderStatusFilter,
} from "@/components/erp/sales/orders/useSalesOrdersWorkspace";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

function SalesOrdersWorkspaceContent() {
  const ws = useSalesOrdersWorkspace();
  const { feedback, filter } = ws;

  return (
    <ErpListWorkspaceShell<SalesOrderStatusFilter>
      title="Sales Orders (SO)"
      description="Reserve available branch inventory, check customer credit limits, and trigger Approval Inbox for Credit/Special-Discount orders."
      search={{
        id: "sales-order-search",
        name: "sales_order_search",
        ariaLabel: "Filter sales orders by SO number, customer, branch, or SKU",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter SO / customer / SKU...",
      }}
      createAction={{
        href: "/sales/orders/create",
        label: "Create Sales Order",
        visible: ws.canMutate,
      }}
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
      overlays={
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
      }
    >
      <SalesOrdersList
        orders={filter.filteredItems}
        isFiltered={filter.isFiltered}
        canMutate={ws.canMutate}
        submitting={ws.submitting}
        overridePendingSoId={ws.overridePendingSoId}
        onEditOrder={(so) => {
          ws.setModalError(null);
          ws.editTarget.openWith(so);
        }}
        onSubmitOrder={ws.handleSubmitOrder}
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
