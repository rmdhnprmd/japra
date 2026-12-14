"use client";

import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { ApPaymentPrintModal } from "./ApPaymentPrintModal";
import { ApPaymentsTable } from "./ApPaymentsTable";
import { type ApPaymentTabFilter } from "./apPaymentUtils";
import { useApPaymentsWorkspace } from "./useApPaymentsWorkspace";

function ApPaymentsWorkspaceContent() {
  const vm = useApPaymentsWorkspace();

  return (
    <ErpListWorkspaceShell<ApPaymentTabFilter>
      title="AP Payments & Supplier Deposits"
      description="Disburse single or multi-bill vendor payments and record pre-bill supplier advances (DP PO) into Supplier Credit Receivable (1125)."
      search={{
        id: "ap-payment-search",
        name: "ap_payment_search",
        ariaLabel:
          "Filter AP payments by payment number, supplier, PO number, bill number, or reference",
        value: vm.filter.search,
        onChange: vm.filter.setSearch,
        placeholder: "Filter Payment / Supplier / PO / Bill / Ref...",
      }}
      createAction={{
        href: "/purchasing/payments/create",
        label: "Record AP Payment",
        visible: vm.canCreate,
      }}
      refreshAction={{
        refreshing: vm.loading,
        disabled: vm.loading,
        onClick: () => void vm.reload(),
        ariaLabel: "Refresh AP payments",
      }}
      exportAction={{
        exporting: vm.exportingCsv,
        disabled: vm.loading || vm.exportingCsv,
        onClick: () => void vm.handleExportCsv(),
      }}
      actionsPlacement="sheet"
      subNav={<PurchasingSubNav />}
      tabs={{
        ariaLabel: "Filter AP Payments by type",
        activeKey: vm.filter.statusFilter,
        onChange: vm.filter.setStatusFilter,
        items: vm.filter.statusTabs,
      }}
      feedback={vm.feedback}
      loading={vm.loading}
      loadingMessage="Loading AP Payments..."
      pagination={{
        pagination: vm.filter.paginationMeta,
        onPageChange: vm.filter.setPage,
        onPerPageChange: vm.filter.setPerPage,
        disabled: vm.loading,
      }}
      overlays={
        <ApPaymentPrintModal
          open={vm.printTarget.open}
          payment={vm.printTarget.target}
          onClose={vm.printTarget.close}
          onExited={vm.printTarget.clear}
        />
      }
    >
      <ApPaymentsTable
        payments={vm.payments}
        isFiltered={vm.filter.isFiltered}
        sort={{
          sortKey: vm.filter.sortKey,
          sortDir: vm.filter.sortDir,
          onToggleSort: vm.filter.toggleSort,
        }}
        downloadingPdf={vm.downloadingPdf}
        downloadingProofId={vm.downloadingProofId}
        onPreviewPrint={vm.printTarget.openWith}
        onDownloadPdf={(p) => void vm.handleDownloadPdf(p)}
        onDownloadProof={(p) => void vm.handleDownloadProof(p)}
      />
    </ErpListWorkspaceShell>
  );
}

export function ApPaymentsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading AP Payments...">
      <ApPaymentsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
