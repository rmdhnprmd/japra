"use client";

import { CreditNoteEditModal } from "@/components/erp/sales/credit-notes/CreditNoteEditModal";
import { CreditNotePrintModal } from "@/components/erp/sales/credit-notes/CreditNotePrintModal";
import { CreditNotesList } from "@/components/erp/sales/credit-notes/CreditNotesList";
import {
  buildCreditNoteCancelSummary,
  SalesDraftCancelModal,
} from "@/components/erp/sales/shared/SalesDraftCancelModal";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import {
  useCreditNotesWorkspace,
  type CreditNoteStatusFilter,
} from "@/components/erp/sales/credit-notes/useCreditNotesWorkspace";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

function CreditNotesWorkspaceContent() {
  const {
    feedback,
    redirectBanner,
    notes,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    submitting,
    canCreatePage,
    canCreate,
    canPost,
    modalError,
    setModalError,
    editTarget,
    printTarget,
    cancelTarget,
    downloadingId,
    filter,
    handleUpdateDraft,
    handleSubmitCn,
    handleCancelDraft,
    handlePostReversal,
    handleDownloadPdf,
  } = useCreditNotesWorkspace();

  return (
    <ErpListWorkspaceShell<CreditNoteStatusFilter>
      title="Credit Notes"
      description="Submit return/price-adjustment Credit Notes for approval, Warehouse return stock receipt, and Accountant AR reversal."
      search={{
        id: "credit-note-search",
        name: "credit_note_search",
        ariaLabel: "Filter credit notes by CN number, invoice, customer, PIC, location, creator, reason, or SKU",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter CN / Invoice / Customer / PIC...",
      }}
      createAction={{
        href: "/sales/credit-notes/create",
        label: "Credit Note",
        visible: canCreatePage,
      }}
      refreshAction={{
        refreshing: loading,
        disabled: loading || submitting,
        onClick: () => void reload(),
        ariaLabel: "Refresh credit notes",
      }}
      exportAction={{
        exporting: exportingCsv,
        disabled: loading || exportingCsv,
        onClick: () => void handleExportCsv(),
      }}
      actionsPlacement="sheet"
      subNav={<SalesSubNav />}
      tabs={{
        ariaLabel: "Filter Credit Notes by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={loading}
      loadingMessage="Loading Credit Notes..."
      pagination={{
        pagination: filter.paginationMeta,
        onPageChange: filter.setPage,
        onPerPageChange: filter.setPerPage,
        disabled: loading || submitting,
      }}
      overlays={
        <>
          <CreditNoteEditModal
            open={editTarget.open}
            creditNote={editTarget.target}
            submitting={submitting}
            errorMessage={modalError}
            onClose={() => {
              setModalError(null);
              editTarget.close();
            }}
            onExited={editTarget.clear}
            onSave={handleUpdateDraft}
          />

          <CreditNotePrintModal
            open={printTarget.open}
            creditNote={printTarget.target}
            onClose={printTarget.close}
            onExited={printTarget.clear}
          />

          <SalesDraftCancelModal
            open={cancelTarget.open}
            summary={buildCreditNoteCancelSummary(cancelTarget.target)}
            submitting={submitting}
            errorMessage={modalError}
            onClose={() => {
              setModalError(null);
              cancelTarget.close();
            }}
            onExited={cancelTarget.clear}
            onConfirm={handleCancelDraft}
          />
        </>
      }
    >
      <CreditNotesList
        notes={notes}
        isFiltered={filter.isFiltered}
        sort={{
          sortKey: filter.sortKey,
          sortDir: filter.sortDir,
          onToggleSort: filter.toggleSort,
        }}
        canCreate={canCreate}
        canPost={canPost}
        submitting={submitting}
        downloadingCnId={downloadingId}
        onPreviewPrint={printTarget.openWith}
        onDownloadPdf={handleDownloadPdf}
        onEditCn={(cn) => {
          setModalError(null);
          editTarget.openWith(cn);
        }}
        onSubmitCn={handleSubmitCn}
        onCancelCn={(cn) => {
          setModalError(null);
          cancelTarget.openWith(cn);
        }}
        onPostReversal={handlePostReversal}
      />
    </ErpListWorkspaceShell>
  );
}

export function CreditNotesWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Credit Notes...">
      <CreditNotesWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
