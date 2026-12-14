"use client";

import { CustomerDeleteModal } from "@/components/erp/sales/customers/CustomerDeleteModal";
import { CustomerEditModal } from "@/components/erp/sales/customers/CustomerEditModal";
import { CustomerProposeLimitModal } from "@/components/erp/sales/customers/CustomerProposeLimitModal";
import { CustomersTable } from "@/components/erp/sales/customers/CustomersTable";
import { useCustomersWorkspace } from "@/components/erp/sales/customers/useCustomersWorkspace";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { buildRecordStatusTabs } from "@/components/erp/shared/ui/ErpRecordStatusTabs";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

function CustomersWorkspaceContent() {
  const {
    customers,
    paginationMeta,
    deletedCount,
    statusFilter,
    search,
    debouncedSearch,
    setPage,
    setPerPage,
    sortKey,
    sortDir,
    toggleSort,
    setSearch,
    handleStatusChange,
    canMutate,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    submitting,
    feedback,
    redirectBanner,
    editTarget,
    limitTarget,
    deleteTarget,
    handleProposeLimit,
    handleUpdateProfile,
    handleDeleteCustomer,
    handleRestoreCustomer,
    openDeleteCustomer,
  } = useCustomersWorkspace();

  return (
    <ErpListWorkspaceShell
      title="B2B Customers & Credit Exposure"
      description="Manage customer master records, NPWP, payment terms, and Approval-gated credit limits."
      search={{
        id: "customer-search",
        name: "customer_search",
        ariaLabel: "Filter customers by code, name, PIC, location, or email",
        value: search,
        onChange: setSearch,
        placeholder: "Filter code, name, PIC, location, or email...",
        containerClassName: "sm:w-72",
      }}
      createAction={{
        href: "/sales/customers/create",
        label: "Customer",
        visible: canMutate,
      }}
      refreshAction={{
        refreshing: loading,
        disabled: loading || submitting,
        onClick: () => void reload(),
        ariaLabel: "Refresh customers",
      }}
      exportAction={{
        exporting: exportingCsv,
        disabled: loading || exportingCsv,
        onClick: () => void handleExportCsv(),
      }}
      actionsPlacement="sheet"
      tabs={{
        ariaLabel: "Filter customers by status",
        activeKey: statusFilter,
        onChange: handleStatusChange,
        items: buildRecordStatusTabs(deletedCount),
      }}
      subNav={<SalesSubNav />}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={loading}
      loadingMessage="Loading customers..."
      pagination={{
        pagination: paginationMeta,
        onPageChange: setPage,
        onPerPageChange: setPerPage,
        disabled: loading || submitting,
      }}
      overlays={
        <>
          <CustomerEditModal
            customer={editTarget.target}
            open={editTarget.open}
            submitting={submitting}
            onClose={editTarget.close}
            onExited={editTarget.clear}
            onSave={handleUpdateProfile}
          />
          <CustomerProposeLimitModal
            customer={limitTarget.target}
            open={limitTarget.open}
            submitting={submitting}
            onClose={limitTarget.close}
            onExited={limitTarget.clear}
            onSave={handleProposeLimit}
          />
          <CustomerDeleteModal
            customer={deleteTarget.target}
            open={deleteTarget.open}
            submitting={submitting}
            errorMessage={feedback.errorMessage}
            onClose={deleteTarget.close}
            onExited={deleteTarget.clear}
            onConfirm={handleDeleteCustomer}
          />
        </>
      }
    >
      <CustomersTable
        sortKey={sortKey}
        sortDir={sortDir}
        onToggleSort={toggleSort}
        customers={customers}
        canMutate={canMutate}
        isDeletedView={statusFilter === "deleted"}
        isFiltered={Boolean(debouncedSearch.trim())}
        submitting={submitting}
        onProposeLimit={limitTarget.openWith}
        onEditCustomer={editTarget.openWith}
        onDeleteCustomer={openDeleteCustomer}
        onRestoreCustomer={(customer) => {
          void handleRestoreCustomer(customer);
        }}
      />
    </ErpListWorkspaceShell>
  );
}

export function CustomersWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading customers...">
      <CustomersWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
