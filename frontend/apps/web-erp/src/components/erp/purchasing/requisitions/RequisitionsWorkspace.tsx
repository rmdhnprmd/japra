"use client";

import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { RequisitionPrintModal } from "./RequisitionPrintModal";
import { RequisitionsSummaryStrip } from "./RequisitionsSummaryStrip";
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
        label: "Requisition",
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
      extraActions={
        <ErpSelect
          aria-label="Filter by priority"
          noMargin
          rounded="xl"
          containerClassName="w-full sm:w-auto"
          value={vm.priorityFilter}
          onChange={(e) => vm.setPriorityFilter(e.target.value)}
          className="h-9 min-w-[136px] text-xs"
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
        !vm.loading && vm.summary && vm.summary.total_count > 0 ? (
          <RequisitionsSummaryStrip summary={vm.summary} />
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
