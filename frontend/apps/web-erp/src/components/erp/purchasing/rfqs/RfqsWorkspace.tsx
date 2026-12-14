"use client";

import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { RfqPrintModal } from "./RfqPrintModal";
import { RfqsTable } from "./RfqsTable";
import type { RfqTabFilter } from "./rfqUtils";
import { useRfqsWorkspace } from "./useRfqsWorkspace";

function RfqsWorkspaceContent() {
  const vm = useRfqsWorkspace();

  return (
    <ErpListWorkspaceShell<RfqTabFilter>
      title="RFQs & Vendor Quote Comparison"
      description="Invite multiple suppliers to quote, compare unit prices and lead times side by side, and award the winning offer directly to a PO."
      search={{
        id: "rfq-search",
        name: "rfq_search",
        ariaLabel: "Filter RFQs by RFQ number, title, PR number, supplier, or SKU",
        value: vm.filter.search,
        onChange: vm.filter.setSearch,
        placeholder: "Filter RFQ# / Title / PR# / Supplier / SKU...",
      }}
      createAction={{
        href: "/purchasing/rfqs/create",
        label: "New RFQ",
        visible: vm.canCreate,
      }}
      refreshAction={{
        refreshing: vm.loading,
        disabled: vm.loading,
        onClick: () => void vm.reload(),
        ariaLabel: "Refresh RFQs",
      }}
      exportAction={{
        exporting: vm.exportingCsv,
        disabled: vm.loading || vm.exportingCsv,
        onClick: () => void vm.handleExportCsv(),
      }}
      actionsPlacement="sheet"
      subNav={<PurchasingSubNav />}
      tabs={{
        ariaLabel: "Filter RFQs by status",
        activeKey: vm.filter.statusFilter,
        onChange: vm.filter.setStatusFilter,
        items: vm.filter.statusTabs,
      }}
      beforeContent={
        vm.summary ? (
          <div className="mb-3 flex flex-wrap items-center gap-4 border-b border-line pb-3 text-xs text-muted">
            <span>
              Total: <strong className="font-mono text-ink">{vm.summary.total_count}</strong>
            </span>
            <span>
              Draft: <strong className="font-mono text-ink">{vm.summary.draft_count}</strong>
            </span>
            <span>
              Active Tenders:{" "}
              <strong className="font-mono text-ink">{vm.summary.active_count}</strong>
            </span>
            <span>
              Awarded:{" "}
              <strong className="font-mono text-ink">{vm.summary.awarded_count}</strong>
            </span>
          </div>
        ) : undefined
      }
      feedback={vm.feedback}
      loading={vm.loading}
      loadingMessage="Loading RFQs..."
      pagination={{
        pagination: vm.filter.paginationMeta,
        onPageChange: vm.filter.setPage,
        onPerPageChange: vm.filter.setPerPage,
        disabled: vm.loading,
      }}
      overlays={
        <RfqPrintModal
          open={vm.printTarget.open}
          rfq={vm.printTarget.target}
          onClose={vm.printTarget.close}
          onExited={vm.printTarget.clear}
        />
      }
    >
      <RfqsTable
        rfqs={vm.rfqs}
        isFiltered={vm.filter.isFiltered}
        downloadingPdf={vm.downloadingPdf}
        onPreviewPrint={vm.printTarget.openWith}
        onDownloadPdf={(rfq) => void vm.handleDownloadPdf(rfq)}
      />
    </ErpListWorkspaceShell>
  );
}

export function RfqsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading RFQs...">
      <RfqsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
