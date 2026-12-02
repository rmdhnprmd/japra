"use client";

import { QuotationDetailsSection } from "@/components/erp/sales/quotations/QuotationDetailsSection";
import { QuotationSummarySidebar } from "@/components/erp/sales/quotations/QuotationSummarySidebar";
import { SalesDocumentCreateShell } from "@/components/erp/sales/shared/SalesDocumentCreateShell";
import { useCreateQuotationForm } from "@/components/erp/sales/quotations/useCreateQuotationForm";

export function CreateQuotationWorkspace() {
  const form = useCreateQuotationForm();
  const { branchScope } = form;

  return (
    <SalesDocumentCreateShell
      title="Create Sales Quotation"
      description="Create a multi-item B2B quotation with target branch, customer, validity date, unit prices, discounts, and estimated PPN."
      backHref="/sales/quotations"
      backLabel="Back to Quotations"
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      onSubmit={form.handleSubmit}
      idPrefix="create-quotation"
      itemsTitle="Quotation Items"
      itemsDescription="Add 1–100 SKUs to this quotation with UoM, unit price, discount, and PPN rate."
      lines={form.lines}
      products={form.products}
      branchId={branchScope.effectiveBranchId}
      submitting={form.submittingMode !== null}
      onAddLine={form.addLine}
      onUpdateLine={form.updateLine}
      onRemoveLine={form.removeLine}
      detailsSection={
        <QuotationDetailsSection
          idPrefix="create-quotation"
          isAllBranchesScope={branchScope.isAllBranchesScope}
          branches={branchScope.activeBranches}
          effectiveBranchId={branchScope.effectiveBranchId}
          effectiveBranch={branchScope.effectiveBranch}
          onBranchChange={branchScope.setManualBranchId}
          customers={form.customers}
          customerId={form.customerId}
          selectedCustomer={form.selectedCustomer}
          onCustomerChange={form.setCustomerId}
          validUntil={form.validUntil}
          onValidUntilChange={form.setValidUntil}
          notes={form.notes}
          onNotesChange={form.setNotes}
        />
      }
      sidebar={
        <QuotationSummarySidebar
          branch={branchScope.effectiveBranch}
          customer={form.selectedCustomer}
          validUntil={form.validUntil}
          selectedItemCount={form.selectedItemCount}
          totals={form.totals}
          canSubmit={form.products.length > 0 && form.customers.length > 0}
          submittingMode={form.submittingMode}
          onSelectSubmitMode={form.setSubmitMode}
        />
      }
    />
  );
}
