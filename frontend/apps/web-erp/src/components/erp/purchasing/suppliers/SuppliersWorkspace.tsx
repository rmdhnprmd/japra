"use client";

import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { buildRecordStatusTabs } from "@/components/erp/shared/ui/ErpRecordStatusTabs";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { PurchasingSubNav } from "../PurchasingSubNav";
import { SupplierDeleteModal } from "./SupplierDeleteModal";
import { SupplierEditModal } from "./SupplierEditModal";
import { SuppliersTable } from "./SuppliersTable";
import { useSuppliersWorkspace } from "./useSuppliersWorkspace";

function SuppliersWorkspaceContent() {
  const ws = useSuppliersWorkspace();

  return (
    <ErpListWorkspaceShell
      title="Suppliers"
      description="Vendor directory, payment terms, NPWP, and SoD-governed disbursement bank accounts."
      search={{
        id: "supplier-search",
        name: "supplier_search",
        ariaLabel: "Filter suppliers by code, name, PIC, email, or phone",
        value: ws.search,
        onChange: ws.setSearch,
        placeholder: "Filter code, name, PIC, email, or phone...",
        containerClassName: "sm:w-72",
      }}
      createAction={{
        href: "/purchasing/suppliers/create",
        label: "Supplier",
        visible: ws.canMutate,
      }}
      refreshAction={{
        refreshing: ws.loading,
        disabled: ws.loading || ws.submitting,
        onClick: () => void ws.reload(),
        ariaLabel: "Refresh suppliers",
      }}
      exportAction={{
        exporting: ws.exportingCsv,
        disabled: ws.loading || ws.exportingCsv,
        onClick: () => void ws.handleExportCsv(),
      }}
      actionsPlacement="sheet"
      tabs={{
        ariaLabel: "Filter suppliers by status",
        activeKey: ws.statusFilter,
        onChange: ws.handleStatusChange,
        items: buildRecordStatusTabs(ws.deletedCount),
      }}
      subNav={<PurchasingSubNav />}
      feedback={ws.feedback}
      redirectBanner={ws.redirectBanner}
      loading={ws.loading}
      loadingMessage="Loading suppliers..."
      pagination={{
        pagination: ws.paginationMeta,
        onPageChange: ws.setPage,
        onPerPageChange: ws.setPerPage,
        disabled: ws.loading || ws.submitting,
      }}
      overlays={
        <>
          <SupplierEditModal
            open={ws.editTarget.open}
            supplier={ws.editTarget.target}
            submitting={ws.submitting}
            errorMessage={ws.feedback.errorMessage}
            onClose={ws.editTarget.close}
            onExited={ws.editTarget.clear}
            onSubmit={ws.handleUpdate}
          />
          <SupplierDeleteModal
            open={ws.deleteTarget.open}
            supplier={ws.deleteTarget.target}
            submitting={ws.submitting}
            errorMessage={ws.feedback.errorMessage}
            onClose={ws.deleteTarget.close}
            onExited={ws.deleteTarget.clear}
            onConfirm={ws.handleDelete}
          />
        </>
      }
    >
      <SuppliersTable
        sortKey={ws.sortKey}
        sortDir={ws.sortDir}
        onToggleSort={ws.toggleSort}
        suppliers={ws.suppliers}
        canMutate={ws.canMutate}
        isDeletedView={ws.statusFilter === "deleted"}
        isFiltered={Boolean(ws.debouncedSearch.trim())}
        submitting={ws.submitting}
        onEdit={(supplier) => {
          ws.feedback.clearFeedback();
          ws.clearRedirectBanner();
          ws.editTarget.openWith(supplier);
        }}
        onDelete={(supplier) => {
          ws.feedback.clearFeedback();
          ws.clearRedirectBanner();
          ws.deleteTarget.openWith(supplier);
        }}
        onRestore={(supplier) => {
          ws.feedback.clearFeedback();
          void ws.handleRestore(supplier);
        }}
      />
    </ErpListWorkspaceShell>
  );
}

export function SuppliersWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading suppliers...">
      <SuppliersWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
