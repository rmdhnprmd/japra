"use client";

import { ArrowRightLeft, Download, FilePlus2 } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { InventorySubNav } from "../InventorySubNav";
import { CreateReorderActionModal } from "./CreateReorderActionModal";
import { ReplenishmentSummaryStrip } from "./ReplenishmentSummaryStrip";
import { ReplenishmentTable } from "./ReplenishmentTable";
import {
  REPLENISHMENT_TABS,
  type ReplenishmentTabKey,
  useReplenishmentWorkspace,
} from "./useReplenishmentWorkspace";

function ReplenishmentWorkspaceContent() {
  const ws = useReplenishmentWorkspace();
  const hasSelection = ws.selectedItems.length > 0;

  return (
    <ErpListWorkspaceShell<ReplenishmentTabKey>
      title="Replenishment Workbench"
      description="Monitor stock against min reorder levels with incoming PO & transfer visibility, and generate Draft PRs or Transfers in one click."
      subNav={<InventorySubNav />}
      tabs={{
        ariaLabel: "Filter replenishment status",
        activeKey: ws.statusFilter,
        onChange: ws.handleStatusChange,
        items: REPLENISHMENT_TABS,
      }}
      sheetActions={
        <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 sm:w-auto">
          <ErpSearchInput
            id="inventory-replenishment-search"
            name="replenishment_search"
            aria-label="Filter replenishment items"
            value={ws.search}
            onChange={(e) => ws.handleSearchChange(e.target.value)}
            placeholder="Filter SKU / product / branch..."
            containerClassName="min-w-0 flex-1 sm:w-56 sm:flex-none"
          />
          <ErpRefreshButton
            refreshing={ws.loading}
            disabled={ws.loading || ws.submitting}
            onClick={() => void ws.reload()}
            ariaLabel="Refresh replenishment suggestions"
            rounded="xl"
            className="size-9 shrink-0 px-0"
          />
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            rounded="xl"
            className="min-h-9 shrink-0 gap-1.5 px-3.5"
            disabled={ws.loading || ws.exportingCsv}
            onClick={() => void ws.handleExportCsv()}
          >
            <Download className="size-3.5 shrink-0" aria-hidden />
            <span>{ws.exportingCsv ? "Exporting..." : "Export CSV"}</span>
          </ErpButton>
          {ws.canCreateTransfer ? (
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              rounded="xl"
              disabled={!hasSelection || ws.submitting}
              onClick={() => ws.setActionModalMode("TRANSFER")}
              className="min-h-9 shrink-0 gap-1.5 px-3.5"
            >
              <ArrowRightLeft className="size-3.5" aria-hidden />
              <span>Draft Transfer ({ws.selectedItems.length})</span>
            </ErpButton>
          ) : null}
          {ws.canCreatePr ? (
            <ErpButton
              type="button"
              variant="primary"
              size="sm"
              rounded="xl"
              disabled={!hasSelection || ws.submitting}
              onClick={() => ws.setActionModalMode("PR")}
              className="min-h-9 shrink-0 gap-1.5 px-3.5"
            >
              <FilePlus2 className="size-3.5" aria-hidden />
              <span>Draft PR ({ws.selectedItems.length})</span>
            </ErpButton>
          ) : null}
        </div>
      }
      feedback={ws.feedback}
      loading={ws.loading}
      loadingMessage="Calculating projected stock & incoming supply..."
      pagination={ws.paginationProps}
      overlays={
        <CreateReorderActionModal
          mode={ws.actionModalMode}
          selectedItems={ws.selectedItems}
          submitting={ws.submitting}
          onClose={() => ws.setActionModalMode(null)}
          onConfirmPr={ws.handleGeneratePr}
          onConfirmTransfer={ws.handleGenerateTransfer}
        />
      }
    >
      <div className="space-y-4">
        <ReplenishmentSummaryStrip summary={ws.summary} />
        <ReplenishmentTable
          items={ws.items}
          isFiltered={ws.statusFilter !== "ALL" || ws.search.trim().length > 0}
          selectedKeys={ws.selectedKeys}
          qtyOverrides={ws.qtyOverrides}
          onToggleSelect={ws.toggleSelect}
          onChangeOrderQty={ws.setOrderQty}
        />
      </div>
    </ErpListWorkspaceShell>
  );
}

export function ReplenishmentWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Replenishment Workbench...">
      <ReplenishmentWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
