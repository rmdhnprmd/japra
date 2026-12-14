"use client";

import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { InventorySubNav } from "../InventorySubNav";
import { TransfersTable } from "./TransfersTable";
import {
  useTransfersWorkspace,
  type TransferStatusFilter,
} from "./useTransfersWorkspace";

function TransfersWorkspaceContent() {
  const ws = useTransfersWorkspace();
  const { filter } = ws;

  return (
    <ErpListWorkspaceShell<TransferStatusFilter>
      title="Branch Transfers"
      description="Internal unit transfers, inter-unit requisitions (Business+), emergency BAP relocations, and shortage/excess resolution."
      actionsPlacement="sheet"
      search={{
        id: "inventory-transfer-search",
        name: "transfer_search",
        ariaLabel: "Filter transfers by number, branch, scope, or SKU",
        value: filter.search,
        onChange: ws.handleSearchChange,
        placeholder: "Filter TRF / branch / SKU...",
        containerClassName: "w-56 max-w-full sm:w-64",
      }}
      createAction={{
        href: "/inventory/transfers/create",
        label: "Create Transfer",
        visible: ws.canMutate,
      }}
      subNav={<InventorySubNav />}
      tabs={{
        ariaLabel: "Filter branch transfers by status",
        activeKey: filter.statusFilter,
        onChange: ws.handleStatusChange,
        items: filter.statusTabs,
        className: "lg:flex-wrap 2xl:flex-nowrap",
      }}
      feedback={ws.feedback}
      redirectBanner={ws.redirectBanner}
      onDismissRedirectBanner={ws.clearRedirectBanner}
      loading={ws.loading}
      loadingMessage="Loading transfers..."
      pagination={ws.paginationProps}
    >
      <TransfersTable
        transfers={ws.pagedTransfers}
        isFiltered={filter.isFiltered}
        canMutate={ws.canMutate}
        currentUserId={ws.currentUserId}
        currentBranchId={ws.currentBranchId}
        isTenantAdmin={ws.isTenantAdmin}
        submitting={ws.submitting}
        tenantTimezone={ws.tenantTimezone}
        sortKey={ws.sort.sortKey}
        sortDir={ws.sort.sortDir}
        onToggleSort={ws.sort.toggleSort}
        onDispatch={ws.handleDispatch}
        onReceive={ws.handleReceive}
      />
    </ErpListWorkspaceShell>
  );
}

export function TransfersWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading transfers...">
      <TransfersWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
