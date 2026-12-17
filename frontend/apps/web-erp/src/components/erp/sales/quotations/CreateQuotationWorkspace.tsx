"use client";

import { CurrencyRateSelector } from "@/components/erp/finance/shared/CurrencyRateSelector";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { QuotationDetailsSection } from "@/components/erp/sales/quotations/QuotationDetailsSection";
import { QuotationSummarySidebar } from "@/components/erp/sales/quotations/QuotationSummarySidebar";
import { useCreateQuotationForm } from "@/components/erp/sales/quotations/useCreateQuotationForm";
import { SalesLineItemsSheetSection } from "@/components/erp/sales/shared/SalesLineItemsSheetSection";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";

export function CreateQuotationWorkspace() {
  const form = useCreateQuotationForm();
  const { branchScope } = form;

  return (
    <ErpSplitCreateShell
      title="Create Sales Quotation"
      description="Create a multi-item B2B quotation with target branch, customer, validity date, unit prices, discounts, and estimated PPN."
      backHref="/sales/quotations"
      backLabel="Back to Quotations"
      subNav={<SalesSubNav />}
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading customers and SKU catalog..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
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
          />

          <SalesLineItemsSheetSection
            idPrefix="create-quotation"
            title="Quotation Items"
            description="Add 1–100 SKUs to this quotation with UoM, unit price, discount, and PPN rate."
            lines={form.lines}
            products={form.products}
            branchId={branchScope.effectiveBranchId}
            submitting={form.submittingMode !== null}
            onAddLine={form.addLine}
            onUpdateLine={form.updateLine}
            onRemoveLine={form.removeLine}
          />

          <ErpSplitFormSection
            title="Transaction Currency"
            description="Select IDR or foreign currency (auto-fetched via BI JISDOR or manual override)."
          >
            <CurrencyRateSelector
              idPrefix="create-quotation-fx"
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
            id="create-quotation-notes"
            title="Notes & Quotation Terms"
            description="Optional delivery conditions, validity remarks, or commercial terms printed on the quotation."
            label="Quotation Terms"
            placeholder="e.g., Price includes Jakarta delivery; valid for 7 days from issue date."
            value={form.notes}
            onChange={form.setNotes}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <QuotationSummarySidebar
          user={branchScope.context?.user}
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
