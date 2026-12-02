"use client";

import { ErpConfirmModal } from "@/components/erp/shared/overlays/ErpConfirmModal";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { formatIdr } from "@/lib/workspace/formatters";
import { PurchasingSubNav } from "../PurchasingSubNav";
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
  const submitBill = ws.submitTarget.target;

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

          <ErpConfirmModal
            open={ws.submitTarget.open}
            onClose={() => {
              ws.setModalError(null);
              ws.submitTarget.close();
            }}
            onExited={ws.submitTarget.clear}
            ariaLabel="Confirm Supplier Bill submission"
            eyebrow="Submit for 3-Way Match"
            eyebrowTone="accent"
            title={submitBill ? `Submit ${submitBill.bill_number}?` : "Submit Supplier Bill?"}
            errorMessage={ws.modalError}
            submitting={ws.submitting}
            confirmLabel="Submit for 3-Way Match"
            confirmTone="cta"
            onConfirm={() => {
              void ws.handleConfirmSubmit();
            }}
          >
            {submitBill ? (
              <p>
                Submit bill{" "}
                <span className="font-mono font-semibold text-ink">{submitBill.bill_number}</span>{" "}
                for <span className="font-semibold text-ink">{submitBill.supplier_name ?? "Supplier"}</span>{" "}
                totaling{" "}
                <span className="font-mono font-semibold text-ink">
                  {formatIdr(submitBill.total_amount)}
                </span>{" "}
                to Accounting for 3-way verification? Once submitted, draft line items can no longer be edited.
              </p>
            ) : null}
          </ErpConfirmModal>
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
        onSubmitBill={(bill) => {
          ws.setModalError(null);
          ws.submitTarget.openWith(bill);
        }}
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
