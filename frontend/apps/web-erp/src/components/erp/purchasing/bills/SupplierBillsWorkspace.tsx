"use client";

import { ErpSheetConfirmModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { formatIdr } from "@/lib/workspace/formatters";
import { PurchasingSubNav } from "../PurchasingSubNav";
import { SupplierBillCancelModal } from "./SupplierBillCancelModal";
import { SupplierBillEditModal } from "./SupplierBillEditModal";
import { SupplierBillPrintModal } from "./SupplierBillPrintModal";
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
      }}
      createAction={{
        href: "/purchasing/bills/create",
        label: "Supplier Bill",
        visible: ws.canMutate,
      }}
      refreshAction={{
        refreshing: ws.loading,
        disabled: ws.loading || ws.submitting,
        onClick: () => void ws.reload(),
        ariaLabel: "Refresh supplier bills",
      }}
      exportAction={{
        exporting: ws.exportingCsv,
        disabled: ws.loading || ws.exportingCsv,
        onClick: () => void ws.handleExportCsv(),
      }}
      actionsPlacement="sheet"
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
      pagination={{
        pagination: filter.paginationMeta,
        onPageChange: filter.setPage,
        onPerPageChange: filter.setPerPage,
        disabled: ws.loading || ws.submitting,
      }}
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

          <ErpSheetConfirmModal
            open={ws.submitTarget.open}
            onClose={() => {
              ws.setModalError(null);
              ws.submitTarget.close();
            }}
            onExited={ws.submitTarget.clear}
            titleId="supplier-bill-submit-workspace-modal-title"
            subtitle="Submit for 3-Way Match"
            code={submitBill?.bill_number}
            title={submitBill ? `Submit ${submitBill.bill_number}?` : "Submit Supplier Bill?"}
            errorMessage={ws.modalError}
            submitting={ws.submitting}
            confirmLabel="Submit for 3-Way Match"
            confirmVariant="cta"
            onConfirm={() => {
              void ws.handleConfirmSubmit();
            }}
          >
            {submitBill ? (
              <p className="text-xs leading-relaxed text-muted">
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
          </ErpSheetConfirmModal>
          <SupplierBillPrintModal
            open={ws.printTarget.open}
            bill={ws.printTarget.target}
            onClose={ws.printTarget.close}
            onExited={ws.printTarget.clear}
          />
        </>
      }
    >
      <SupplierBillsTable
        bills={ws.bills}
        isFiltered={filter.isFiltered}
        sort={{
          sortKey: filter.sortKey,
          sortDir: filter.sortDir,
          onToggleSort: filter.toggleSort,
        }}
        canSubmit={ws.canMutate}
        submitting={ws.submitting}
        downloadingPdf={ws.downloadingPdf}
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
        onPrintBill={(bill) => ws.printTarget.openWith(bill)}
        onDownloadPdfBill={(bill) => void ws.handleDownloadPdf(bill)}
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
