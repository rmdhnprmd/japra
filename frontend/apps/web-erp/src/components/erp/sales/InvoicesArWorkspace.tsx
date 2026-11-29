"use client";

import { SalesInvoiceFormCard } from "@/components/erp/sales/SalesInvoiceFormCard";
import { SalesInvoicePrintModal } from "@/components/erp/sales/SalesInvoicePrintModal";
import { SalesInvoicesList } from "@/components/erp/sales/SalesInvoicesList";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { type InvoiceStatusFilter } from "@/components/erp/sales/salesInvoiceFilters";
import { useInvoicesArWorkspace } from "@/components/erp/sales/useInvoicesArWorkspace";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ErpListWorkspaceShell";

export function InvoicesArWorkspace() {
  const {
    currentUserId,
    feedback,
    loading,
    submitting,
    orders,
    customers,
    accounts,
    canCreateInvoice,
    canVerifyAr,
    printTarget,
    downloadingId,
    filter,
    handleCreate,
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
      subNav={<SalesSubNav />}
      tabs={{
        ariaLabel: "Filter Sales Invoices by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      beforeContent={
        canCreateInvoice ? (
          <SalesInvoiceFormCard
            orders={orders}
            customers={customers}
            submitting={submitting}
            onCreate={handleCreate}
          />
        ) : null
      }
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
