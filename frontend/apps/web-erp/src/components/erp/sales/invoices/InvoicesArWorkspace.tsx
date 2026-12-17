"use client";

import { NsfpManagementPanel } from "@/components/erp/sales/invoices/NsfpManagementPanel";
import { SalesInvoicePrintModal } from "@/components/erp/sales/invoices/SalesInvoicePrintModal";
import { SalesInvoicesList } from "@/components/erp/sales/invoices/SalesInvoicesList";
import { SalesInvoicesSummaryStrip } from "@/components/erp/sales/invoices/SalesInvoicesSummaryStrip";
import { type InvoiceStatusFilter } from "@/components/erp/sales/invoices/salesInvoiceFilters";
import { useInvoicesArWorkspace } from "@/components/erp/sales/invoices/useInvoicesArWorkspace";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import {
  buildSalesInvoiceCancelSummary,
  SalesDraftCancelModal,
} from "@/components/erp/sales/shared/SalesDraftCancelModal";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

function InvoicesArWorkspaceContent() {
  const {
    currentUserId,
    feedback,
    redirectBanner,
    invoices,
    summary,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    submitting,
    accounts,
    canCreateInvoice,
    canVerifyAr,
    printTarget,
    cancelTarget,
    cancelError,
    downloadingId,
    filter,
    handleIssueInvoice,
    openCancelModal,
    closeCancelModal,
    handleCancelInvoice,
    handleVerifyAr,
    handleRequestFallback,
    handleDownloadPdf,
  } = useInvoicesArWorkspace();

  return (
    <ErpListWorkspaceShell<InvoiceStatusFilter>
      title="Sales Invoices & AR Verification"
      description="Accountant/Finance-exclusive billing and AR settlement verification (blocked from SO maker for strict SoD)."
      search={{
        id: "sales-invoice-search",
        name: "sales_invoice_search",
        ariaLabel: "Filter sales invoices by invoice number, Tax Invoice, SO, customer, PIC, location, creator, or reference",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter Inv / SO / Customer / PIC...",
        containerClassName: "sm:w-72",
      }}
      createAction={{
        href: "/sales/invoices/create",
        label: "Sales Invoice",
        visible: canCreateInvoice,
      }}
      refreshAction={{
        refreshing: loading,
        disabled: loading || submitting,
        onClick: () => void reload(),
        ariaLabel: "Refresh sales invoices",
      }}
      exportAction={{
        exporting: exportingCsv,
        disabled: loading || exportingCsv,
        onClick: () => void handleExportCsv(),
      }}
      actionsPlacement="sheet"
      subNav={<SalesSubNav />}
      tabs={{
        ariaLabel: "Filter Sales Invoices by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      redirectBanner={redirectBanner}
      beforeContent={
        <div className="space-y-4">
          <NsfpManagementPanel
            canManage={canCreateInvoice}
            onNotice={feedback.setNotice}
            onError={feedback.setErrorMessage}
          />
          {!loading && summary && summary.total_count > 0 ? (
            <SalesInvoicesSummaryStrip summary={summary} />
          ) : null}
        </div>
      }
      loading={loading}
      loadingMessage="Loading Sales Invoices..."
      pagination={{
        pagination: filter.paginationMeta,
        onPageChange: filter.setPage,
        onPerPageChange: filter.setPerPage,
        disabled: loading || submitting,
      }}
      overlays={
        <>
          <SalesInvoicePrintModal
            open={printTarget.open}
            invoice={printTarget.target}
            onClose={printTarget.close}
            onExited={printTarget.clear}
          />
          <SalesDraftCancelModal
            open={cancelTarget.open}
            summary={buildSalesInvoiceCancelSummary(cancelTarget.target)}
            submitting={submitting}
            errorMessage={cancelError}
            onClose={closeCancelModal}
            onExited={cancelTarget.clear}
            onConfirm={handleCancelInvoice}
          />
        </>
      }
    >
      <SalesInvoicesList
        invoices={invoices}
        isFiltered={filter.isFiltered}
        sort={{
          sortKey: filter.sortKey,
          sortDir: filter.sortDir,
          onToggleSort: filter.toggleSort,
        }}
        accounts={accounts}
        currentUserId={currentUserId}
        canCreateInvoice={canCreateInvoice}
        canVerifyAr={canVerifyAr}
        submitting={submitting}
        downloadingInvoiceId={downloadingId}
        onPreviewPrint={printTarget.openWith}
        onDownloadPdf={(inv) => void handleDownloadPdf(inv)}
        onIssueInvoice={(inv) => void handleIssueInvoice(inv)}
        onCancelDraft={openCancelModal}
        onVerifyAr={handleVerifyAr}
        onRequestFallback={handleRequestFallback}
      />
    </ErpListWorkspaceShell>
  );
}

export function InvoicesArWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Sales Invoices...">
      <InvoicesArWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
