"use client";

import { SalesInvoiceDetailsSection } from "@/components/erp/sales/invoices/SalesInvoiceDetailsSection";
import { SalesInvoiceLineItemsEditor } from "@/components/erp/sales/invoices/SalesInvoiceLineItemsEditor";
import { SalesInvoiceSummarySidebar } from "@/components/erp/sales/invoices/SalesInvoiceSummarySidebar";
import { useCreateSalesInvoiceForm } from "@/components/erp/sales/invoices/useCreateSalesInvoiceForm";
import { SalesDocumentCreateShell } from "@/components/erp/sales/shared/SalesDocumentCreateShell";

export function CreateSalesInvoiceWorkspace() {
  const form = useCreateSalesInvoiceForm();
  const { branchScope } = form;

  const canSubmit = Boolean(form.selectedOrder) || form.customers.length > 0;

  return (
    <SalesDocumentCreateShell
      title="Issue Sales Invoice"
      description="Issue an Accountant/Finance B2B Sales Invoice from a Confirmed/Delivered Sales Order or manual billing lines, recognizing AR (1120)."
      backHref="/sales/invoices"
      backLabel="Back to Sales Invoices"
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading Sales Orders, customers, and SKU catalog..."
      onSubmit={form.handleSubmit}
      detailsSection={
        <SalesInvoiceDetailsSection
          isAllBranchesScope={branchScope.isAllBranchesScope}
          branches={branchScope.activeBranches}
          effectiveBranchId={branchScope.effectiveBranchId}
          effectiveBranch={branchScope.effectiveBranch}
          onBranchChange={branchScope.setManualBranchId}
          orders={form.orders}
          salesOrderId={form.salesOrderId}
          selectedOrder={form.selectedOrder}
          onSalesOrderChange={form.handleSalesOrderChange}
          customers={form.customers}
          customerId={form.customerId}
          selectedCustomer={form.selectedCustomer}
          onCustomerChange={form.handleCustomerChange}
          dueDate={form.dueDate}
          onDueDateChange={form.handleDueDateChange}
          taxInvoiceNo={form.taxInvoiceNo}
          onTaxInvoiceNoChange={form.setTaxInvoiceNo}
          notes={form.notes}
          onNotesChange={form.setNotes}
        />
      }
      itemsSection={
        <SalesInvoiceLineItemsEditor
          selectedOrder={form.selectedOrder}
          lines={form.lines}
          products={form.products}
          submitting={form.submitting}
          onAddLine={form.addLine}
          onUpdateLine={form.updateLine}
          onRemoveLine={form.removeLine}
        />
      }
      sidebar={
        <SalesInvoiceSummarySidebar
          branch={branchScope.effectiveBranch}
          selectedOrder={form.selectedOrder}
          selectedCustomer={form.selectedCustomer}
          dueDate={form.dueDate}
          taxInvoiceNo={form.taxInvoiceNo}
          lineCount={form.lineCount}
          totals={form.totals}
          canSubmit={canSubmit}
          submitting={form.submitting}
        />
      }
    />
  );
}
