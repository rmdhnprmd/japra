"use client";

import { useRouter } from "next/navigation";
import { QuotationEditModal } from "@/components/erp/sales/quotations/QuotationEditModal";
import { QuotationEmailModal } from "@/components/erp/sales/quotations/QuotationEmailModal";
import { QuotationPrintModal } from "@/components/erp/sales/quotations/QuotationPrintModal";
import { QuotationRejectModal } from "@/components/erp/sales/quotations/QuotationRejectModal";
import { QuotationWhatsappModal } from "@/components/erp/sales/quotations/QuotationWhatsappModal";
import { QuotationsList } from "@/components/erp/sales/quotations/QuotationsList";
import {
  buildQuotationCancelSummary,
  SalesDraftCancelModal,
} from "@/components/erp/sales/shared/SalesDraftCancelModal";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import {
  useQuotationsWorkspace,
  type QuotationStatusFilter,
} from "@/components/erp/sales/quotations/useQuotationsWorkspace";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

function QuotationsWorkspaceContent() {
  const router = useRouter();
  const ws = useQuotationsWorkspace();
  const { feedback, filter } = ws;

  return (
    <ErpListWorkspaceShell<QuotationStatusFilter>
      title="Sales Quotations"
      description="Draft B2B quotes, track validity, and convert accepted quotes into Sales Orders."
      search={{
        id: "quotation-search",
        name: "quotation_search",
        ariaLabel: "Filter sales quotations by quotation number, customer, PIC, location, branch, creator, or SKU",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter SQ / customer / PIC / SKU...",
      }}
      createAction={{
        href: "/sales/quotations/create",
        label: "Quotation",
        visible: ws.canMutate,
      }}
      refreshAction={{
        refreshing: ws.loading,
        disabled: ws.loading || ws.submitting,
        onClick: () => void ws.reload(),
        ariaLabel: "Refresh sales quotations",
      }}
      exportAction={{
        exporting: ws.exportingCsv,
        disabled: ws.loading || ws.exportingCsv,
        onClick: () => void ws.handleExportCsv(),
      }}
      actionsPlacement="sheet"
      subNav={<SalesSubNav />}
      tabs={{
        ariaLabel: "Filter Sales Quotations by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      redirectBanner={ws.redirectBanner}
      loading={ws.loading}
      loadingMessage="Loading quotations..."
      pagination={{
        pagination: filter.paginationMeta,
        onPageChange: filter.setPage,
        onPerPageChange: filter.setPerPage,
        disabled: ws.loading || ws.submitting,
      }}
      overlays={
        <>
          <QuotationEditModal
            open={ws.editTarget.open}
            quotation={ws.editTarget.target}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.editTarget.close();
            }}
            onExited={ws.editTarget.clear}
            onSave={ws.handleUpdateDraft}
          />

          <SalesDraftCancelModal
            open={ws.cancelTarget.open}
            summary={buildQuotationCancelSummary(ws.cancelTarget.target)}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.cancelTarget.close();
            }}
            onExited={ws.cancelTarget.clear}
            onConfirm={ws.handleCancelDraft}
          />

          <QuotationRejectModal
            open={ws.rejectTarget.open}
            quotation={ws.rejectTarget.target}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.rejectTarget.close();
            }}
            onExited={ws.rejectTarget.clear}
            onConfirm={ws.handleRejectQuotation}
          />

          <QuotationPrintModal
            open={ws.printTarget.open}
            quotation={ws.printTarget.target}
            tenantName={ws.tenantName}
            onClose={ws.printTarget.close}
            onExited={ws.printTarget.clear}
          />

          <QuotationEmailModal
            open={ws.emailTarget.open}
            quotation={ws.emailTarget.target}
            tenantName={ws.tenantName}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.emailTarget.close();
            }}
            onExited={ws.emailTarget.clear}
            onSend={ws.handleSendEmail}
          />

          <QuotationWhatsappModal
            open={ws.whatsappTarget.open}
            quotation={ws.whatsappTarget.target}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.whatsappTarget.close();
            }}
            onExited={ws.whatsappTarget.clear}
            onGenerateLink={ws.handleCreateWhatsappLink}
          />
        </>
      }
    >
      <QuotationsList
        quotations={ws.quotations}
        isFiltered={filter.isFiltered}
        sort={{
          sortKey: filter.sortKey,
          sortDir: filter.sortDir,
          onToggleSort: filter.toggleSort,
        }}
        canMutate={ws.canMutate}
        submitting={ws.submitting}
        downloadingId={ws.downloadingId}
        onEditQuotation={(sq) => {
          ws.setModalError(null);
          ws.editTarget.openWith(sq);
        }}
        onCancelQuotation={(sq) => {
          ws.setModalError(null);
          ws.cancelTarget.openWith(sq);
        }}
        onRejectQuotation={(sq) => {
          ws.setModalError(null);
          ws.rejectTarget.openWith(sq);
        }}
        onPrintQuotation={(sq) => ws.printTarget.openWith(sq)}
        onDownloadPdf={(sq) => void ws.handleDownloadPdf(sq)}
        onWhatsappQuotation={(sq) => {
          ws.setModalError(null);
          ws.whatsappTarget.openWith(sq);
        }}
        onEmailQuotation={(sq) => {
          ws.setModalError(null);
          ws.emailTarget.openWith(sq);
        }}
        onStatusTransition={ws.handleStatusTransition}
        onConvert={ws.handleConvert}
        onViewOrders={() => router.push("/sales/orders")}
      />
    </ErpListWorkspaceShell>
  );
}

export function QuotationsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading quotations...">
      <QuotationsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
