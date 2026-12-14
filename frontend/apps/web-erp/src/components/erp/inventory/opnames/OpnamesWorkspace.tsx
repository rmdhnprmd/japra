"use client";

import { Plus } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { InventorySubNav } from "../InventorySubNav";
import { OpnameCancelConfirmModal } from "./OpnameCancelConfirmModal";
import { OpnameStartModal } from "./OpnameStartModal";
import { OpnameSubmitConfirmModal } from "./OpnameSubmitConfirmModal";
import { OpnamesTable } from "./OpnamesTable";
import type { OpnameStatusFilter } from "./opnameUtils";
import { useOpnamesWorkspace } from "./useOpnamesWorkspace";

function OpnamesWorkspaceContent() {
  const ws = useOpnamesWorkspace();

  return (
    <ErpListWorkspaceShell<OpnameStatusFilter>
      title="Stock Opname"
      description="Timestamped per-SKU physical count snapshots routed to Approval Inbox before posting GL adjustments."
      subNav={<InventorySubNav />}
      tabs={{
        ariaLabel: "Filter stock opnames by status",
        activeKey: ws.filter.statusFilter,
        onChange: ws.handleStatusChange,
        items: ws.filter.statusTabs,
        className: "lg:flex-wrap 2xl:flex-nowrap",
      }}
      sheetActions={
        <div className="flex w-full min-w-0 items-center justify-between gap-2.5 sm:w-auto sm:justify-end">
          <ErpSearchInput
            id="inventory-opname-search"
            name="opname_search"
            aria-label="Filter stock opnames by OPN number, branch, auditor, SKU, or notes"
            value={ws.filter.search}
            onChange={(e) => ws.handleSearchChange(e.target.value)}
            placeholder="Filter OPN / branch / SKU / notes..."
            containerClassName="min-w-0 flex-1 sm:w-64 sm:flex-none"
          />
          {ws.canMutate ? (
            <ErpButton
              type="button"
              variant="primary"
              rounded="xl"
              disabled={ws.submitting}
              onClick={() => ws.setStartModalOpen(true)}
              className="min-h-9 shrink-0 px-3.5"
            >
              <Plus className="size-3.5" aria-hidden />
              <span>Start Opname</span>
            </ErpButton>
          ) : null}
        </div>
      }
      feedback={ws.feedback}
      loading={ws.loading}
      loadingMessage="Loading opname sessions..."
      pagination={ws.paginationProps}
      overlays={
        <>
          <OpnameStartModal
            open={ws.startModalOpen}
            submitting={ws.submitting}
            onClose={() => ws.setStartModalOpen(false)}
            onStart={ws.handleStart}
          />
          <OpnameSubmitConfirmModal
            open={ws.submitTarget.open}
            opname={ws.submitTarget.target}
            submitting={ws.submitting}
            onClose={ws.submitTarget.close}
            onExited={ws.submitTarget.clear}
            onConfirm={ws.handleConfirmSubmit}
          />
          <OpnameCancelConfirmModal
            open={ws.cancelTarget.open}
            opname={ws.cancelTarget.target}
            submitting={ws.submitting}
            onClose={ws.cancelTarget.close}
            onExited={ws.cancelTarget.clear}
            onConfirm={ws.handleConfirmCancel}
          />
        </>
      }
    >
      <OpnamesTable
        opnames={ws.pagedOpnames}
        isFiltered={ws.filter.isFiltered}
        canMutate={ws.canMutate}
        submitting={ws.submitting}
        tenantTimezone={ws.tenantTimezone}
        sortKey={ws.sort.sortKey}
        sortDir={ws.sort.sortDir}
        onToggleSort={ws.sort.toggleSort}
        onStartNew={() => ws.setStartModalOpen(true)}
        onRequestSubmit={(opname) => ws.submitTarget.openWith(opname)}
        onRequestCancel={(opname) => ws.cancelTarget.openWith(opname)}
      />
    </ErpListWorkspaceShell>
  );
}

export function OpnamesWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading opname sessions...">
      <OpnamesWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
