"use client";

import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { DebitNoteCancelModal } from "./DebitNoteCancelModal";
import { DebitNoteEditModal } from "./DebitNoteEditModal";
import { DebitNotePrintModal } from "./DebitNotePrintModal";
import { DebitNotesTable } from "./DebitNotesTable";
import {
  useDebitNotesWorkspace,
  type DebitNoteStatusFilter,
} from "./useDebitNotesWorkspace";

function DebitNotesWorkspaceContent() {
  const vm = useDebitNotesWorkspace();

  return (
    <ErpListWorkspaceShell<DebitNoteStatusFilter>
      title="Debit Notes"
      description="Create purchase returns or vendor price adjustments, dispatch physical returns from Warehouse, and post AP debit adjustments."
      search={{
        id: "debit-note-search",
        name: "debit_note_search",
        ariaLabel:
          "Filter debit notes by DN number, supplier bill, GRN, supplier, reason, or creator",
        value: vm.filter.search,
        onChange: vm.filter.setSearch,
        placeholder: "Filter DN / Bill / GRN / Supplier...",
      }}
      createAction={{
        href: "/purchasing/debit-notes/create",
        label: "Debit Note",
        visible: vm.canCreate,
      }}
      refreshAction={{
        refreshing: vm.loading,
        disabled: vm.loading || vm.submitting,
        onClick: () => void vm.reload(),
        ariaLabel: "Refresh debit notes",
      }}
      exportAction={{
        exporting: vm.exportingCsv,
        disabled: vm.loading || vm.exportingCsv,
        onClick: () => void vm.handleExportCsv(),
      }}
      actionsPlacement="sheet"
      subNav={<PurchasingSubNav />}
      tabs={{
        ariaLabel: "Filter Debit Notes by status",
        activeKey: vm.filter.statusFilter,
        onChange: vm.filter.setStatusFilter,
        items: vm.filter.statusTabs,
      }}
      feedback={vm.feedback}
      redirectBanner={vm.redirectBanner}
      loading={vm.loading}
      loadingMessage="Loading Debit Notes..."
      pagination={{
        pagination: vm.filter.paginationMeta,
        onPageChange: vm.filter.setPage,
        onPerPageChange: vm.filter.setPerPage,
        disabled: vm.loading || vm.submitting,
      }}
      overlays={
        <>
          <DebitNoteEditModal
            open={vm.editTarget.open}
            debitNote={vm.editTarget.target}
            submitting={vm.submitting}
            errorMessage={vm.modalError}
            onClose={() => {
              vm.setModalError(null);
              vm.editTarget.close();
            }}
            onExited={vm.editTarget.clear}
            onSave={vm.handleUpdateDraft}
          />

          <DebitNotePrintModal
            open={vm.printTarget.open}
            debitNote={vm.printTarget.target}
            onClose={vm.printTarget.close}
            onExited={vm.printTarget.clear}
          />

          <DebitNoteCancelModal
            open={vm.cancelTarget.open}
            debitNote={vm.cancelTarget.target}
            submitting={vm.submitting}
            errorMessage={vm.modalError}
            onClose={() => {
              vm.setModalError(null);
              vm.cancelTarget.close();
            }}
            onExited={vm.cancelTarget.clear}
            onConfirm={vm.handleCancelDraft}
          />
        </>
      }
    >
      <DebitNotesTable
        notes={vm.notes}
        isFiltered={vm.filter.isFiltered}
        sort={{
          sortKey: vm.filter.sortKey,
          sortDir: vm.filter.sortDir,
          onToggleSort: vm.filter.toggleSort,
        }}
        canCreate={vm.canCreate}
        canDispatchReturn={vm.canDispatchReturn}
        canPost={vm.canPost}
        submitting={vm.submitting}
        downloadingPdf={vm.downloadingPdf}
        onPreviewPrint={vm.printTarget.openWith}
        onDownloadPdf={vm.handleDownloadPdf}
        onEditDn={(dn) => {
          vm.setModalError(null);
          vm.editTarget.openWith(dn);
        }}
        onSubmitDn={vm.handleSubmitDn}
        onCancelDn={(dn) => {
          vm.setModalError(null);
          vm.cancelTarget.openWith(dn);
        }}
        onDispatchReturn={vm.handleDispatchReturn}
        onPostAdjustment={vm.handlePostAdjustment}
      />
    </ErpListWorkspaceShell>
  );
}

export function DebitNotesWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Debit Notes...">
      <DebitNotesWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
