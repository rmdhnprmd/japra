"use client";

import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { PurchaseOrderCancelModal } from "./PurchaseOrderCancelModal";
import { PurchaseOrderEditModal } from "./PurchaseOrderEditModal";
import { PurchaseOrderEmailModal } from "./PurchaseOrderEmailModal";
import { PurchaseOrderPrintModal } from "./PurchaseOrderPrintModal";
import { PurchaseOrderWhatsappModal } from "./PurchaseOrderWhatsappModal";
import { PurchaseOrdersList } from "./PurchaseOrdersList";
import { PurchasingSubNav } from "../PurchasingSubNav";
import {
  usePurchaseOrdersWorkspace,
  type PoStatusFilter,
} from "./usePurchaseOrdersWorkspace";

function PurchaseOrdersWorkspaceContent() {
  const ws = usePurchaseOrdersWorkspace();
  const { feedback, filter } = ws;

  return (
    <ErpListWorkspaceShell<PoStatusFilter>
      title="Purchase Orders"
      description="Draft supplier orders, route through multi-tier Approval Inbox, and track receiving progress."
      search={{
        id: "po-search",
        name: "po_search",
        ariaLabel: "Filter purchase orders by PO number, supplier, or SKU",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter PO / supplier / SKU...",
      }}
      createAction={{
        href: "/purchasing/orders/create",
        label: "Create Purchase Order",
        visible: ws.canMutate,
      }}
      subNav={<PurchasingSubNav />}
      tabs={{
        ariaLabel: "Filter Purchase Orders by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      redirectBanner={ws.redirectBanner}
      loading={ws.loading}
      loadingMessage="Loading Purchase Orders..."
      overlays={
        <>
          <PurchaseOrderEditModal
            open={ws.editTarget.open}
            order={ws.editTarget.target}
            suppliers={ws.suppliers}
            products={ws.products}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.editTarget.close();
            }}
            onExited={ws.editTarget.clear}
            onSubmit={ws.handleUpdate}
          />

          <PurchaseOrderCancelModal
            open={ws.cancelTarget.open}
            order={ws.cancelTarget.target}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.cancelTarget.close();
            }}
            onExited={ws.cancelTarget.clear}
            onConfirm={ws.handleCancel}
          />

          <PurchaseOrderPrintModal
            open={ws.printTarget.open}
            order={ws.printTarget.target}
            tenantName={ws.tenantName}
            onClose={ws.printTarget.close}
            onExited={ws.printTarget.clear}
          />

          <PurchaseOrderEmailModal
            open={ws.emailTarget.open}
            order={ws.emailTarget.target}
            tenantName={ws.tenantName}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.emailTarget.close();
            }}
            onExited={ws.emailTarget.clear}
            onSend={ws.handleSendEmail}
          />

          <PurchaseOrderWhatsappModal
            open={ws.whatsappTarget.open}
            order={ws.whatsappTarget.target}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.whatsappTarget.close();
            }}
            onExited={ws.whatsappTarget.clear}
            onGenerateLink={ws.handleCreateWhatsappLink}
          />
        </>
      }
    >
      <PurchaseOrdersList
        orders={filter.filteredItems}
        isFiltered={filter.isFiltered}
        canSubmit={ws.canMutate}
        submitting={ws.submitting}
        onEditPo={(po) => {
          ws.setModalError(null);
          ws.editTarget.openWith(po);
        }}
        onCancelPo={(po) => {
          ws.setModalError(null);
          ws.cancelTarget.openWith(po);
        }}
        onPrintPo={(po) => ws.printTarget.openWith(po)}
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
