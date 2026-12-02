"use client";

import { CreditNotePrintModal } from "@/components/erp/sales/credit-notes/CreditNotePrintModal";
import { CreditNotesList } from "@/components/erp/sales/credit-notes/CreditNotesList";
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
    loading,
    submitting,
    canCreatePage,
    canCreate,
    canPost,
    printTarget,
    downloadingId,
    filter,
    handleSubmitCn,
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
        ariaLabel: "Filter credit notes by CN number, invoice, customer, reason, or SKU",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter CN / Invoice / Customer / SKU...",
      }}
      createAction={{
        href: "/sales/credit-notes/create",
        label: "Create Credit Note",
        visible: canCreatePage,
      }}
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
      overlays={
        <CreditNotePrintModal
          open={printTarget.open}
          creditNote={printTarget.target}
          onClose={printTarget.close}
          onExited={printTarget.clear}
        />
      }
    >
      <CreditNotesList
        notes={filter.filteredItems}
        isFiltered={filter.isFiltered}
        canCreate={canCreate}
        canPost={canPost}
        submitting={submitting}
        downloadingCnId={downloadingId}
        onPreviewPrint={printTarget.openWith}
        onDownloadPdf={handleDownloadPdf}
        onSubmitCn={handleSubmitCn}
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
