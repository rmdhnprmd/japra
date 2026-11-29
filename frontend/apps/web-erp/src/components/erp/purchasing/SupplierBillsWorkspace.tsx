"use client";

import { ErpListWorkspaceShell } from "@/components/erp/shared/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ErpSuspenseBoundary";
import { PurchasingSubNav } from "./PurchasingSubNav";
import { SupplierBillCancelModal } from "./SupplierBillCancelModal";
import { SupplierBillEditModal } from "./SupplierBillEditModal";
import { SupplierBillsTable } from "./SupplierBillsTable";
import {
  useSupplierBillsWorkspace,
  type BillStatusFilter,
} from "./useSupplierBillsWorkspace";

function SupplierBillsWorkspaceContent() {
  const ws = useSupplierBillsWorkspace();
  const { feedback, filter } = ws;

  return (
    <ErpListWorkspaceShell<BillStatusFilter>
      title="Supplier Bills"
      description="Draft vendor invoices with Tax Invoice (Faktur Pajak) metadata and submit to the Accountant 3-way match queue."
      search={{
        id: "bill-search",
        name: "bill_search",
        ariaLabel: "Filter supplier bills by bill number, vendor invoice, Tax Invoice, PO, or supplier",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter Bill / Inv / Tax Invoice / PO...",
        containerClassName: "sm:w-72",
      }}
      createAction={{
        href: "/purchasing/bills/create",
        label: "Create Supplier Bill",
        visible: ws.canMutate,
      }}
      subNav={<PurchasingSubNav />}
      tabs={{
        ariaLabel: "Filter Supplier Bills by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      redirectBanner={ws.redirectBanner}
      loading={ws.loading}
      loadingMessage="Loading Supplier Bills..."
      overlays={
        <>
          <SupplierBillEditModal
            open={ws.editTarget.open}
            bill={ws.editTarget.target}
            suppliers={ws.suppliers}
            orders={ws.orders}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.editTarget.close();
            }}
            onExited={ws.editTarget.clear}
            onSubmit={ws.handleUpdate}
          />

          <SupplierBillCancelModal
            open={ws.cancelTarget.open}
            bill={ws.cancelTarget.target}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.cancelTarget.close();
            }}
            onExited={ws.cancelTarget.clear}
            onConfirm={ws.handleCancel}
          />
        </>
      }
    >
      <SupplierBillsTable
        bills={filter.filteredItems}
        isFiltered={filter.isFiltered}
        canSubmit={ws.canMutate}
        submitting={ws.submitting}
        onEditBill={(bill) => {
          ws.setModalError(null);
          ws.editTarget.openWith(bill);
        }}
        onCancelBill={(bill) => {
          ws.setModalError(null);
          ws.cancelTarget.openWith(bill);
        }}
        onSubmitBill={ws.handleSubmit}
      />
    </ErpListWorkspaceShell>
  );
}

export function SupplierBillsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Supplier Bills...">
      <SupplierBillsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
