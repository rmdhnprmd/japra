"use client";

import { SalesDocumentCreateShell } from "@/components/erp/sales/shared/SalesDocumentCreateShell";
import { SalesOrderDetailsSection } from "@/components/erp/sales/orders/SalesOrderDetailsSection";
import { SalesOrderSummarySidebar } from "@/components/erp/sales/orders/SalesOrderSummarySidebar";
import { useCreateSalesOrderForm } from "@/components/erp/sales/orders/useCreateSalesOrderForm";

export function CreateSalesOrderWorkspace() {
  const form = useCreateSalesOrderForm();
  const { branchScope } = form;

  return (
    <SalesDocumentCreateShell
      title="Create Sales Order"
      description="Create a multi-item B2B Sales Order draft with branch stock visibility, payment terms, discounts, and PPN."
      backHref="/sales/orders"
      backLabel="Back to Sales Orders"
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      onSubmit={form.handleSubmit}
      idPrefix="create-so"
      itemsTitle="Order Items"
      itemsDescription="Add 1–100 SKUs to this Sales Order with UoM, unit price, discount, and PPN rate."
      lines={form.lines}
      products={form.products}
      branchId={branchScope.effectiveBranchId}
      submitting={form.submittingMode !== null}
      onAddLine={form.addLine}
      onUpdateLine={form.updateLine}
      onRemoveLine={form.removeLine}
      detailsSection={
        <SalesOrderDetailsSection
          idPrefix="create-so"
          isAllBranchesScope={branchScope.isAllBranchesScope}
          branches={branchScope.activeBranches}
          effectiveBranchId={branchScope.effectiveBranchId}
          effectiveBranch={branchScope.effectiveBranch}
          onBranchChange={branchScope.setManualBranchId}
          customers={form.customers}
          customerId={form.customerId}
          selectedCustomer={form.selectedCustomer}
          onCustomerChange={form.setCustomerId}
          paymentTermsType={form.paymentTermsType}
          onPaymentTermsChange={form.setPaymentTermsType}
          hasSpecialDiscount={form.hasSpecialDiscount}
          hasLineDiscount={form.hasLineDiscount}
          onSpecialDiscountChange={form.setHasSpecialDiscount}
          notes={form.notes}
          onNotesChange={form.setNotes}
          grandTotal={form.totals.total}
        />
      }
      sidebar={
        <SalesOrderSummarySidebar
          branch={branchScope.effectiveBranch}
          customer={form.selectedCustomer}
          paymentTermsType={form.paymentTermsType}
          hasSpecialDiscount={form.effectiveSpecialDiscount}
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
