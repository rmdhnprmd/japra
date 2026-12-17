"use client";

import type { StockAdjustmentReasonCode } from "@japra/api-contract";
import { Download } from "lucide-react";
import {
  ErpButton,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { InventorySubNav } from "../InventorySubNav";
import { AdjustmentPrintModal } from "./AdjustmentPrintModal";
import { AdjustmentsTable } from "./AdjustmentsTable";
import {
  ADJUSTMENT_REASON_OPTIONS,
  type AdjustmentStatusFilter,
} from "./adjustmentUtils";
import { useAdjustmentsWorkspace } from "./useAdjustmentsWorkspace";

function AdjustmentsWorkspaceContent() {
  const ws = useAdjustmentsWorkspace();

  return (
    <ErpListWorkspaceShell<AdjustmentStatusFilter>
      title="Stock Adjustments"
      description="Reason-coded inventory write-offs and surplus adjustments routed through Approval Inbox into perpetual GL postings."
      createAction={{
        href: "/inventory/adjustments/create",
        label: "Adjustment",
        visible: ws.canMutate,
      }}
      subNav={<InventorySubNav />}
      tabs={{
        ariaLabel: "Filter stock adjustments by status",
        activeKey: ws.filter.statusFilter,
        onChange: ws.handleStatusChange,
        items: ws.filter.statusTabs,
        className: "lg:flex-wrap 2xl:flex-nowrap",
      }}
      sheetActions={
        <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 sm:w-auto">
          <ErpSearchInput
            id="inventory-adjustment-search"
            name="adjustment_search"
            aria-label="Filter stock adjustments"
            value={ws.filter.search}
            onChange={(e) => ws.handleSearchChange(e.target.value)}
            placeholder="Filter ADJ / SKU / notes..."
            containerClassName="min-w-0 flex-1 sm:w-56 sm:flex-none"
          />
          <ErpSelect
            aria-label="Filter by reason code"
            noMargin
            sizeVariant="compact"
            value={ws.reasonFilter}
            onChange={(e) =>
              ws.handleReasonChange(
                e.target.value as StockAdjustmentReasonCode | "ALL",
              )
            }
            className="w-40"
          >
            <option value="ALL">All Reasons</option>
            {ADJUSTMENT_REASON_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </ErpSelect>
          <ErpRefreshButton
            refreshing={ws.loading}
            disabled={ws.loading || ws.submitting}
            onClick={() => void ws.reload()}
            ariaLabel="Refresh stock adjustments"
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
        </div>
      }
      feedback={ws.feedback}
      loading={ws.loading}
      loadingMessage="Loading stock adjustments..."
      pagination={ws.paginationProps}
      overlays={
        <AdjustmentPrintModal
          open={ws.printTarget.open}
          adjustment={ws.printTarget.target}
          onClose={ws.printTarget.close}
          onExited={ws.printTarget.clear}
        />
      }
    >
      <AdjustmentsTable
        adjustments={ws.pagedItems}
        isFiltered={
          ws.filter.statusFilter !== "ALL" ||
          ws.reasonFilter !== "ALL" ||
          ws.filter.search.trim().length > 0
        }
        canMutate={ws.canMutate}
        submitting={ws.submitting}
        downloadingPdf={ws.downloadingPdf}
        onPreviewPrint={ws.printTarget.openWith}
        onDownloadPdf={ws.handleDownloadPdf}
        onSubmitDraft={ws.handleSubmitDraft}
        onCancelDraft={ws.handleCancelDraft}
      />
    </ErpListWorkspaceShell>
  );
}

export function AdjustmentsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Stock Adjustments...">
      <AdjustmentsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
