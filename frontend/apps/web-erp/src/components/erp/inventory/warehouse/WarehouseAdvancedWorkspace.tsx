"use client";

import { ArrowDownUp, Download } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { InventorySubNav } from "../InventorySubNav";
import { BatchesTable } from "./BatchesTable";
import { BinsTable } from "./BinsTable";
import { ExpiryAlertsTable } from "./ExpiryAlertsTable";
import { FefoAllocationDrawer } from "./FefoAllocationDrawer";
import { WarehouseMetricsStrip } from "./WarehouseMetricsStrip";
import { useWarehouseWorkspace } from "./useWarehouseWorkspace";
import type { WarehouseTab } from "./warehouseUtils";

function WarehouseAdvancedWorkspaceContent() {
  const ws = useWarehouseWorkspace();

  const createHref =
    ws.tab === "bins"
      ? "/inventory/warehouse/create?mode=bin"
      : "/inventory/warehouse/create?mode=batch";
  const createLabel = ws.tab === "bins" ? "New Bin" : "Receive Batch";

  const searchPlaceholder =
    ws.tab === "bins"
      ? "Filter bin code / name / zone..."
      : ws.tab === "expiry"
        ? "Filter batch / SKU / severity..."
        : "Filter batch / SKU / bin...";

  return (
    <ErpListWorkspaceShell<WarehouseTab>
      title="Batch, Expiry & Bins"
      description="Lot & batch traceability, bin location control, expiry monitoring, and FEFO/FIFO stock allocation."
      createAction={{
        href: createHref,
        label: createLabel,
        visible: ws.canMutate,
      }}
      subNav={<InventorySubNav />}
      tabs={{
        ariaLabel: "Warehouse advanced sections",
        activeKey: ws.tab,
        onChange: ws.handleTabChange,
        items: ws.tabItems,
      }}
      sheetActions={
        <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 sm:w-auto">
          <ErpSearchInput
            id="inventory-warehouse-search"
            name="warehouse_search"
            aria-label="Filter warehouse records"
            value={ws.search}
            onChange={(e) => ws.handleSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            containerClassName="min-w-0 flex-1 sm:w-56 sm:flex-none"
          />

          <ErpRefreshButton
            refreshing={ws.loading}
            disabled={ws.loading || ws.submitting}
            onClick={() => void ws.reload()}
            ariaLabel="Refresh warehouse records"
            rounded="xl"
            className="size-9 shrink-0 px-0"
          />

          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            rounded="xl"
            className="min-h-9 shrink-0 gap-1.5 whitespace-nowrap px-3.5"
            disabled={ws.loading || ws.exportingCsv}
            onClick={() => void ws.handleExportCsv()}
          >
            <Download className="size-3.5 shrink-0" aria-hidden />
            <span>{ws.exportingCsv ? "Exporting..." : "Export CSV"}</span>
          </ErpButton>

          {ws.canMutate ? (
            <ErpButton
              type="button"
              variant="secondary"
              rounded="xl"
              onClick={() => ws.openAllocationDrawer()}
              className="min-h-9 shrink-0 px-3.5 font-semibold"
            >
              <ArrowDownUp className="size-3.5 text-accent" aria-hidden />
              <span>FEFO / FIFO Pick</span>
            </ErpButton>
          ) : null}
        </div>
      }
      feedback={ws.feedback}
      redirectBanner={ws.redirectBanner}
      onDismissRedirectBanner={ws.clearRedirectBanner}
      beforeContent={ws.overview ? <WarehouseMetricsStrip overview={ws.overview} /> : null}
      loading={ws.loading}
      loadingMessage="Loading warehouse tracking..."
      pagination={ws.paginationProps}
      overlays={
        <FefoAllocationDrawer
          open={ws.allocationDrawerOpen}
          products={ws.products}
          branches={ws.branches}
          defaultBranchId={ws.defaultBranchId}
          presetProductId={ws.allocationPresetProductId}
          onClose={ws.closeAllocationDrawer}
          onRefresh={ws.refreshWithNotice}
        />
      }
    >
      {ws.tab === "batches" ? (
        <BatchesTable
          batches={ws.pagedBatches}
          bins={ws.bins}
          isFiltered={ws.isFiltered}
          canMutate={ws.canMutate}
          submitting={ws.submitting}
          sortKey={ws.batchSort.sortKey}
          sortDir={ws.batchSort.sortDir}
          onToggleSort={ws.batchSort.toggleSort}
          onTransferBin={ws.handleTransferBin}
          onToggleStatus={ws.handleToggleBatchStatus}
        />
      ) : ws.tab === "bins" ? (
        <BinsTable
          bins={ws.pagedBins}
          isFiltered={ws.isFiltered}
          canMutate={ws.canMutate}
          submitting={ws.submitting}
          sortKey={ws.binSort.sortKey}
          sortDir={ws.binSort.sortDir}
          onToggleSort={ws.binSort.toggleSort}
          onToggleActive={ws.handleToggleBinActive}
        />
      ) : (
        <ExpiryAlertsTable
          alerts={ws.pagedAlerts}
          isFiltered={ws.isFiltered}
          canMutate={ws.canMutate}
          sortKey={ws.expirySort.sortKey}
          sortDir={ws.expirySort.sortDir}
          onToggleSort={ws.expirySort.toggleSort}
          onOpenAllocation={(productId) => ws.openAllocationDrawer(productId ?? "")}
        />
      )}
    </ErpListWorkspaceShell>
  );
}

export function WarehouseAdvancedWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading warehouse tracking...">
      <WarehouseAdvancedWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
