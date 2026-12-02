"use client";

import { SalesInvoicePrintModal } from "@/components/erp/sales/invoices/SalesInvoicePrintModal";
import { SalesInvoicesList } from "@/components/erp/sales/invoices/SalesInvoicesList";
import { type InvoiceStatusFilter } from "@/components/erp/sales/invoices/salesInvoiceFilters";
import { useInvoicesArWorkspace } from "@/components/erp/sales/invoices/useInvoicesArWorkspace";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

function InvoicesArWorkspaceContent() {
  const {
    currentUserId,
    feedback,
    redirectBanner,
    loading,
    submitting,
    accounts,
    canCreateInvoice,
    canVerifyAr,
    printTarget,
    downloadingId,
    filter,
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
        ariaLabel: "Filter sales invoices by invoice number, Tax Invoice, SO, customer, or reference",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter Inv / Tax Invoice / SO / Customer...",
        containerClassName: "sm:w-72",
      }}
      createAction={{
        href: "/sales/invoices/create",
        label: "Issue Sales Invoice",
        visible: canCreateInvoice,
      }}
      subNav={<SalesSubNav />}
      tabs={{
        ariaLabel: "Filter Sales Invoices by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={loading}
      loadingMessage="Loading Sales Invoices..."
      overlays={
        <SalesInvoicePrintModal
          open={printTarget.open}
          invoice={printTarget.target}
          onClose={printTarget.close}
          onExited={printTarget.clear}
        />
      }
    >
      <SalesInvoicesList
        invoices={filter.filteredItems}
        isFiltered={filter.isFiltered}
        accounts={accounts}
        currentUserId={currentUserId}
        canVerifyAr={canVerifyAr}
        submitting={submitting}
        downloadingInvoiceId={downloadingId}
        onPreviewPrint={printTarget.openWith}
        onDownloadPdf={(inv) => void handleDownloadPdf(inv)}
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
