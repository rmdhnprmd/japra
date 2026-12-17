"use client";

import { AnalyticDimensionSelectors } from "@/components/erp/finance/shared/AnalyticDimensionSelectors";
import { CurrencyRateSelector } from "@/components/erp/finance/shared/CurrencyRateSelector";
import { SalesInvoiceDetailsSection } from "@/components/erp/sales/invoices/SalesInvoiceDetailsSection";
import { SalesInvoiceLineItemsEditor } from "@/components/erp/sales/invoices/SalesInvoiceLineItemsEditor";
import { SalesInvoiceSummarySidebar } from "@/components/erp/sales/invoices/SalesInvoiceSummarySidebar";
import { useCreateSalesInvoiceForm } from "@/components/erp/sales/invoices/useCreateSalesInvoiceForm";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";

const ID_PREFIX = "create-invoice";

export function CreateSalesInvoiceWorkspace() {
  const form = useCreateSalesInvoiceForm();
  const { branchScope } = form;

  const canSubmit = Boolean(form.selectedOrder) || form.customers.length > 0;
  const hasValidLines = form.selectedOrder
    ? form.selectedOrder.lines.length > 0
    : form.lines.some(
        (line) =>
          Boolean(line.description.trim()) && (Number(line.qty) || 0) > 0,
      );

  return (
    <ErpSplitCreateShell
      title="Issue Sales Invoice"
      description="Bill from a confirmed Sales Order or enter manual invoice lines with due date and Faktur Pajak."
      backHref="/sales/invoices"
      backLabel="Back to Sales Invoices"
      subNav={<SalesSubNav />}
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading Sales Orders, customers, and SKU catalog..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <SalesInvoiceDetailsSection
            idPrefix={ID_PREFIX}
            isAllBranchesScope={branchScope.isAllBranchesScope}
            branches={branchScope.activeBranches}
            effectiveBranchId={branchScope.effectiveBranchId}
            effectiveBranch={branchScope.effectiveBranch}
            onBranchChange={branchScope.setManualBranchId}
            orders={form.orders}
            salesOrderId={form.salesOrderId}
            selectedOrder={form.selectedOrder}
            onSalesOrderChange={form.handleSalesOrderChange}
            invoiceMode={form.invoiceMode}
            onInvoiceModeChange={form.setInvoiceMode}
            orderDeliveryOrders={form.orderDeliveryOrders}
            selectedDoIds={form.selectedDoIds}
            onToggleDo={form.toggleDoSelection}
            progressPercent={form.progressPercent}
            onProgressPercentChange={form.setProgressPercent}
            progressLabel={form.progressLabel}
            onProgressLabelChange={form.setProgressLabel}
            customers={form.customers}
            customerId={form.customerId}
            selectedCustomer={form.selectedCustomer}
            onCustomerChange={form.handleCustomerChange}
            dueDate={form.dueDate}
            onDueDateChange={form.handleDueDateChange}
            autoAllocateNsfp={form.autoAllocateNsfp}
            onAutoAllocateNsfpChange={form.setAutoAllocateNsfp}
            taxInvoiceNo={form.taxInvoiceNo}
            onTaxInvoiceNoChange={form.setTaxInvoiceNo}
            disabled={form.submitting}
          />

          <SalesInvoiceLineItemsEditor
            idPrefix={ID_PREFIX}
            selectedOrder={form.selectedOrder}
            lines={form.lines}
            products={form.products}
            submitting={form.submitting}
            onAddLine={form.addLine}
            onUpdateLine={form.updateLine}
            onRemoveLine={form.removeLine}
          />

          <ErpSplitFormSection
            title="Currency & Analytic Dimensions"
            description="Optional multi-currency settlement rate and Cost Center / Department / Project GL tags."
          >
            <div className="space-y-4">
              <CurrencyRateSelector
                idPrefix={`${ID_PREFIX}-fx`}
                currencyCode={form.currencyCode}
                exchangeRate={form.exchangeRate}
                foreignTotal={form.totals.total}
                onChange={({ currencyCode, exchangeRate }) => {
                  form.setCurrencyCode(currencyCode);
                  form.setExchangeRate(exchangeRate);
                }}
              />
              <AnalyticDimensionSelectors
                idPrefix={`${ID_PREFIX}-dim`}
                branchId={branchScope.effectiveBranchId}
                value={form.dimensions}
                onChange={form.setDimensions}
              />
            </div>
          </ErpSplitFormSection>

          <ErpSplitNotesSection
            id={`${ID_PREFIX}-notes`}
            title="Notes & Billing Instructions"
            description="Optional. Printed on the invoice or kept for AR reconciliation."
            label="Internal Notes"
            placeholder="Billing instructions, customer PO reference, or AR reconciliation remark..."
            value={form.notes}
            onChange={form.setNotes}
            disabled={form.submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <SalesInvoiceSummarySidebar
          user={branchScope.context?.user}
          branch={branchScope.effectiveBranch}
          selectedOrder={form.selectedOrder}
          selectedCustomer={form.selectedCustomer}
          dueDate={form.dueDate}
          taxInvoiceNo={form.taxInvoiceNo}
          lineCount={form.lineCount}
          hasValidLines={hasValidLines}
          totals={form.totals}
          canSubmit={canSubmit}
          submitting={form.submitting}
          submitIntent={form.submitIntent}
          onSelectIntent={form.setSubmitIntent}
        />
      }
    />
  );
}
