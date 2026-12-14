"use client";

import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { formatIdr } from "@/lib/workspace/formatters";
import { RequisitionPrintModal } from "./RequisitionPrintModal";
import { RequisitionsTable } from "./RequisitionsTable";
import { PR_PRIORITY_OPTIONS, type PrTabFilter } from "./prUtils";
import { useRequisitionsWorkspace } from "./useRequisitionsWorkspace";

function RequisitionsWorkspaceContent() {
  const vm = useRequisitionsWorkspace();

  return (
    <ErpListWorkspaceShell<PrTabFilter>
      title="Purchase Requisitions"
      description="Internal purchase requests from branches/departments routed through Approval Inbox before sourcing RFQs or issuing POs."
      search={{
        id: "pr-search",
        name: "pr_search",
        ariaLabel: "Filter requisitions by PR number, department, requester, or SKU",
        value: vm.filter.search,
        onChange: vm.filter.setSearch,
        placeholder: "Filter PR# / Dept / Requester / SKU...",
      }}
      createAction={{
        href: "/purchasing/requisitions/create",
        label: "New Requisition",
        visible: vm.canCreate,
      }}
      refreshAction={{
        refreshing: vm.loading,
        disabled: vm.loading,
        onClick: () => void vm.reload(),
        ariaLabel: "Refresh purchase requisitions",
      }}
      exportAction={{
        exporting: vm.exportingCsv,
        disabled: vm.loading || vm.exportingCsv,
        onClick: () => void vm.handleExportCsv(),
      }}
      sheetActions={
        <ErpSelect
          aria-label="Filter by priority"
          value={vm.priorityFilter}
          onChange={(e) => vm.setPriorityFilter(e.target.value)}
          className="h-9 min-w-[130px] text-xs"
        >
          <option value="ALL">All Priorities</option>
          {PR_PRIORITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </ErpSelect>
      }
      actionsPlacement="sheet"
      subNav={<PurchasingSubNav />}
      tabs={{
        ariaLabel: "Filter requisitions by status",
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
              Pending Approval:{" "}
              <strong className="font-mono text-ink">{vm.summary.pending_approval_count}</strong>
            </span>
            <span>
              Ready to Source:{" "}
              <strong className="font-mono text-ink">{vm.summary.approved_count}</strong>
            </span>
            <span>
              Open Est. Value:{" "}
              <strong className="font-mono text-ink">
                {formatIdr(vm.summary.open_estimated_total)}
              </strong>
            </span>
          </div>
        ) : undefined
      }
      feedback={vm.feedback}
      loading={vm.loading}
      loadingMessage="Loading Purchase Requisitions..."
      pagination={{
        pagination: vm.filter.paginationMeta,
        onPageChange: vm.filter.setPage,
        onPerPageChange: vm.filter.setPerPage,
        disabled: vm.loading,
      }}
      overlays={
        <RequisitionPrintModal
          open={vm.printTarget.open}
          requisition={vm.printTarget.target}
          onClose={vm.printTarget.close}
          onExited={vm.printTarget.clear}
        />
      }
    >
      <RequisitionsTable
        requisitions={vm.requisitions}
        isFiltered={vm.filter.isFiltered || vm.priorityFilter !== "ALL"}
        downloadingPdf={vm.downloadingPdf}
        onPreviewPrint={vm.printTarget.openWith}
        onDownloadPdf={(pr) => void vm.handleDownloadPdf(pr)}
      />
    </ErpListWorkspaceShell>
  );
}

export function RequisitionsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Purchase Requisitions...">
      <RequisitionsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
