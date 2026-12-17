"use client";

import { Download, FileDown } from "lucide-react";
import {
  ErpButton,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { InventorySubNav } from "../InventorySubNav";
import { CostLayersAndSettingsSection } from "./CostLayersAndSettingsSection";
import { InventoryValuationPrintModal } from "./InventoryValuationPrintModal";
import { StockAgingReportSection } from "./StockAgingReportSection";
import { ValuationReportSection } from "./ValuationReportSection";
import {
  type InventoryReportTabKey,
  useInventoryReports,
} from "./useInventoryReports";

function InventoryReportsContent() {
  const vm = useInventoryReports();

  return (
    <ErpListWorkspaceShell<InventoryReportTabKey>
      title="Inventory Valuation & Stock Aging"
      description="As-of-date Moving Average valuation reconciled against GL COA 1130, alongside stock aging & dead-stock buckets."
      subNav={<InventorySubNav />}
      tabs={{
        ariaLabel: "Select inventory report view",
        activeKey: vm.tab,
        onChange: vm.setTab,
        items: [
          { key: "VALUATION", label: "Valuation & GL Reconciliation" },
          { key: "AGING", label: "Stock Aging / Dead Stock" },
          { key: "COST_LAYERS", label: "Cost Layers & Settings" },
        ],
      }}
      sheetActions={
        <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 sm:w-auto">
          <ErpInput
            id="inventory-report-as-of"
            type="date"
            aria-label="As-of date"
            value={vm.asOfDate}
            onChange={(e) => vm.setAsOfDate(e.target.value)}
            className="h-9 w-40"
          />
          <ErpSearchInput
            id="inventory-report-search"
            name="report_search"
            aria-label="Filter report items"
            value={vm.search}
            onChange={(e) => vm.setSearch(e.target.value)}
            placeholder="Filter SKU / product / branch..."
            containerClassName="min-w-0 flex-1 sm:w-56 sm:flex-none"
          />
          <ErpRefreshButton
            refreshing={vm.loading}
            disabled={vm.loading}
            onClick={() => void vm.reload()}
            ariaLabel="Refresh inventory report"
            rounded="xl"
            className="size-9 shrink-0 px-0"
          />
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            rounded="xl"
            className="min-h-9 shrink-0 gap-1.5 px-3.5"
            disabled={vm.loading || vm.exportingCsv}
            onClick={() => void vm.handleExportCsv()}
          >
            <Download className="size-3.5 shrink-0" aria-hidden />
            <span>{vm.exportingCsv ? "Exporting..." : "Export CSV"}</span>
          </ErpButton>
          {vm.tab === "VALUATION" ? (
            <ErpButton
              type="button"
              variant="primary"
              size="sm"
              rounded="xl"
              className="min-h-9 shrink-0 gap-1.5 px-3.5"
              disabled={vm.loading}
              aria-label="Preview and export inventory valuation report as PDF"
              onClick={vm.openPdfPreview}
            >
              <FileDown className="size-3.5 shrink-0" aria-hidden />
              <span>Export PDF</span>
            </ErpButton>
          ) : null}
        </div>
      }
      feedback={vm.feedback}
      loading={vm.loading}
      loadingMessage="Calculating inventory report..."
      pagination={vm.paginationProps}
    >
      {vm.tab === "VALUATION" ? (
        <ValuationReportSection report={vm.valuation} />
      ) : vm.tab === "AGING" ? (
        <StockAgingReportSection
          report={vm.aging}
          bucketFilter={vm.bucketFilter}
          onSelectBucket={vm.setBucketFilter}
        />
      ) : (
        <CostLayersAndSettingsSection
          settings={vm.valuationSettings}
          layers={vm.costLayers}
          layerStatusFilter={vm.layerStatusFilter}
          savingMethod={vm.savingMethod}
          onChangeLayerStatus={vm.setLayerStatusFilter}
          onSaveDefaultMethod={vm.handleSaveDefaultMethod}
        />
      )}
      <InventoryValuationPrintModal
        open={vm.pdfPreviewOpen}
        target={vm.pdfPreviewTarget}
        onClose={vm.closePdfPreview}
        onExited={vm.clearPdfPreviewTarget}
      />
    </ErpListWorkspaceShell>
  );
}

export function InventoryReportsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Inventory Reports...">
      <InventoryReportsContent />
    </ErpSuspenseBoundary>
  );
}
