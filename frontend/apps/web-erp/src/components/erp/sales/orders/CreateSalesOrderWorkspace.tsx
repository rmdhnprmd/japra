"use client";

import { CurrencyRateSelector } from "@/components/erp/finance/shared/CurrencyRateSelector";
import {
  SalesOrderDetailsSection,
  SalesOrderPricingSection,
} from "@/components/erp/sales/orders/SalesOrderDetailsSection";
import { SalesOrderSummarySidebar } from "@/components/erp/sales/orders/SalesOrderSummarySidebar";
import { useCreateSalesOrderForm } from "@/components/erp/sales/orders/useCreateSalesOrderForm";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { SalesLineItemsSheetSection } from "@/components/erp/sales/shared/SalesLineItemsSheetSection";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";

const ID_PREFIX = "create-so";

export function CreateSalesOrderWorkspace() {
  const form = useCreateSalesOrderForm();
  const { branchScope } = form;
  const submitting = form.submittingMode !== null;

  return (
    <ErpSplitCreateShell
      title="Create Sales Order"
      description="Draft a multi-item B2B order with branch stock, payment terms, discounts, and PPN."
      backHref="/sales/orders"
      backLabel="Back to Sales Orders"
      subNav={<SalesSubNav />}
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading customers and SKU catalog..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <SalesOrderDetailsSection
            idPrefix={ID_PREFIX}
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
            grandTotal={form.totals.total}
          />

          <SalesLineItemsSheetSection
            idPrefix={ID_PREFIX}
            title="Order Items"
            description="Add 1–100 SKUs with UoM, unit price, discount, and PPN rate."
            lines={form.lines}
            products={form.products}
            branchId={branchScope.effectiveBranchId}
            submitting={submitting}
            onAddLine={form.addLine}
            onUpdateLine={form.updateLine}
            onRemoveLine={form.removeLine}
          />

          <SalesOrderPricingSection
            idPrefix={ID_PREFIX}
            hasSpecialDiscount={form.hasSpecialDiscount}
            hasLineDiscount={form.hasLineDiscount}
            onSpecialDiscountChange={form.setHasSpecialDiscount}
            disabled={submitting}
          />

          <ErpSplitFormSection
            title="Transaction Currency"
            description="Select IDR or foreign currency (auto-fetched via BI JISDOR or manual override)."
          >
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
          </ErpSplitFormSection>

          <ErpSplitNotesSection
            id={`${ID_PREFIX}-notes`}
            title="Notes & Delivery Instructions"
            description="Optional. Printed on the Sales Order and visible to the warehouse."
            label="Instructions"
            placeholder="e.g., Ship available stock first; quote customer PO #4471 on the delivery note."
            value={form.notes}
            onChange={form.setNotes}
            disabled={submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <SalesOrderSummarySidebar
          user={branchScope.context?.user}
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
