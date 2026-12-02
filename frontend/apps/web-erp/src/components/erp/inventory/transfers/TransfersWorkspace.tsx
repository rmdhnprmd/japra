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
  const { feedback, filter } = ws;

  return (
    <ErpListWorkspaceShell<TransferStatusFilter>
      title="Branch Transfers"
      description="Internal unit transfers, inter-unit requisitions (Business+), emergency BAP relocations, and shortage/excess resolution."
      search={{
        id: "inventory-transfer-search",
        name: "transfer_search",
        ariaLabel: "Filter transfers by number, branch, scope, or SKU",
        value: filter.search,
        onChange: (value) => {
          ws.clearRedirectBanner();
          filter.setSearch(value);
        },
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
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      redirectBanner={ws.redirectBanner}
      loading={ws.loading}
      loadingMessage="Loading transfers..."
    >
      <TransfersTable
        transfers={filter.filteredItems}
        isFiltered={filter.isFiltered}
        canMutate={ws.canMutate}
        currentUserId={ws.currentUserId}
        currentBranchId={ws.currentBranchId}
        isTenantAdmin={ws.isTenantAdmin}
        submitting={ws.submitting}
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
