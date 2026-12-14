"use client";

import { useRouter } from "next/navigation";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { PurchasingSubNav } from "../PurchasingSubNav";
import { GrnPrintModal } from "./GrnPrintModal";
import { GrnReverseModal } from "./GrnReverseModal";
import { GrnsTable } from "./GrnsTable";
import { useGrnsWorkspace, type GrnStatusFilter } from "./useGrnsWorkspace";

function GrnsWorkspaceContent() {
  const router = useRouter();
  const ws = useGrnsWorkspace();
  const { feedback, filter } = ws;

  return (
    <ErpListWorkspaceShell<GrnStatusFilter>
      title="Goods Received Notes (GRN)"
      description="Physical intake against APPROVED Purchase Orders with Anti-Self-GRN SoD and Over-Received protection."
      search={{
        id: "grn-search",
        name: "grn_search",
        ariaLabel: "Filter GRN by number, PO, supplier, or delivery note",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter GRN / PO / Delivery Note...",
      }}
      createAction={{
        href: "/purchasing/grn/create",
        label: "Record GRN",
        visible: ws.canMutate,
      }}
      refreshAction={{
        refreshing: ws.loading,
        disabled: ws.loading || ws.submitting,
        onClick: () => void ws.reload(),
        ariaLabel: "Refresh GRNs",
      }}
      exportAction={{
        exporting: ws.exportingCsv,
        disabled: ws.loading || ws.exportingCsv,
        onClick: () => void ws.handleExportCsv(),
      }}
      actionsPlacement="sheet"
      subNav={<PurchasingSubNav />}
      tabs={{
        ariaLabel: "Filter GRN by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      redirectBanner={ws.redirectBanner}
      loading={ws.loading}
      loadingMessage="Loading GRNs..."
      pagination={{
        pagination: filter.paginationMeta,
        onPageChange: filter.setPage,
        onPerPageChange: filter.setPerPage,
        disabled: ws.loading || ws.submitting,
      }}
      overlays={
        <>
          <GrnReverseModal
            open={ws.reverseTarget.open}
            grn={ws.reverseTarget.target}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.reverseTarget.close();
            }}
            onExited={ws.reverseTarget.clear}
            onConfirm={ws.handleReverse}
          />
          <GrnPrintModal
            open={ws.printTarget.open}
            grn={ws.printTarget.target}
            onClose={ws.printTarget.close}
            onExited={ws.printTarget.clear}
          />
        </>
      }
    >
      <GrnsTable
        grns={ws.grns}
        isFiltered={filter.isFiltered}
        sort={{
          sortKey: filter.sortKey,
          sortDir: filter.sortDir,
          onToggleSort: filter.toggleSort,
        }}
        canMutate={ws.canMutate}
        canCreateBill={ws.canCreateBill}
        submitting={ws.submitting}
        downloadingPdf={ws.downloadingPdf}
        onPrintGrn={(grn) => ws.printTarget.openWith(grn)}
        onDownloadPdfGrn={(grn) => void ws.handleDownloadPdf(grn)}
        onCreateBillGrn={(grn) =>
          router.push(`/purchasing/bills/create?po_id=${grn.purchase_order_id}`)
        }
        onReverseGrn={(grn) => {
          ws.setModalError(null);
          ws.reverseTarget.openWith(grn);
        }}
      />
    </ErpListWorkspaceShell>
  );
}

export function GrnsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading GRNs...">
      <GrnsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
