"use client";

import { CurrencyRateSelector } from "@/components/erp/finance/shared/CurrencyRateSelector";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpFormField, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { PurchaseOrderDetailsSection } from "./PurchaseOrderDetailsSection";
import { PurchaseOrderLineItemsSheetSection } from "./PurchaseOrderLineItemsSheetSection";
import { PurchaseOrderSummarySidebar } from "./PurchaseOrderSummarySidebar";
import { useCreatePurchaseOrderForm } from "./useCreatePurchaseOrderForm";

const ID_PREFIX = "create-po";

function CreatePurchaseOrderWorkspaceContent() {
  const form = useCreatePurchaseOrderForm();
  const { branchScope } = form;
  const submitting = form.submittingMode !== null;

  return (
    <ErpSplitCreateShell
      title="Create Purchase Order"
      description="Create a multi-item purchase order with target branch, supplier, delivery date, unit prices, and estimated PPN."
      backHref="/purchasing/orders"
      backLabel="Back to Purchase Orders"
      subNav={<PurchasingSubNav />}
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading suppliers and SKU catalog..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <PurchaseOrderDetailsSection
            idPrefix={ID_PREFIX}
            isAllBranchesScope={branchScope.isAllBranchesScope}
            activeBranches={branchScope.activeBranches}
            effectiveBranchId={branchScope.effectiveBranchId}
            effectiveBranch={branchScope.effectiveBranch}
            onBranchChange={branchScope.setManualBranchId}
            deliveryDate={form.deliveryDate}
            onDeliveryDateChange={form.setDeliveryDate}
            suppliers={form.suppliers}
            supplierId={form.supplierId}
            selectedSupplier={form.selectedSupplier}
            onSupplierChange={form.setSupplierId}
            disabled={submitting}
          />

          <PurchaseOrderLineItemsSheetSection
            idPrefix={ID_PREFIX}
            title="Order Items"
            description="Add 1–100 SKUs to this purchase order with UoM, unit price, and PPN rate."
            lines={form.lines}
            products={form.products}
            projects={form.projects}
            branchId={branchScope.effectiveBranchId}
            submitting={submitting}
            showLineNotes
            onAddLine={form.addLine}
            onUpdateLine={form.updateLine}
            onRemoveLine={form.removeLine}
          />

          <ErpSplitFormSection
            title="Transaction Currency & Project Link"
            description="Select IDR or foreign currency and optional Project Costing allocation."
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
              {form.projects.length > 0 ? (
                <ErpFormField htmlFor={`${ID_PREFIX}-project`} label="Project (Costing Link)">
                  <ErpSelect
                    id={`${ID_PREFIX}-project`}
                    value={form.projectId}
                    onChange={(e) => form.setProjectId(e.target.value)}
                    disabled={submitting}
                  >
                    <option value="">— None —</option>
                    {form.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.project_code} · {p.name}
                      </option>
                    ))}
                  </ErpSelect>
                </ErpFormField>
              ) : null}
            </div>
          </ErpSplitFormSection>

          <ErpSplitNotesSection
            id={`${ID_PREFIX}-notes`}
            title="Notes & Delivery Instructions"
            description="Optional. Printed on the Purchase Order and shared with the supplier and warehouse."
            label="Instructions"
            maxLength={500}
            rows={3}
            placeholder="e.g., Deliver to the rear warehouse before 3:00 PM; include the Tax Invoice (Faktur Pajak)."
            value={form.notes}
            onChange={form.setNotes}
            disabled={submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <PurchaseOrderSummarySidebar
          user={branchScope.context?.user}
          branch={branchScope.effectiveBranch}
          supplier={form.selectedSupplier}
          deliveryDate={form.deliveryDate}
          selectedItemCount={form.selectedItemCount}
          totals={form.totals}
          canSubmit={form.products.length > 0 && form.suppliers.length > 0}
          submittingMode={form.submittingMode}
          onSelectSubmitMode={form.setSubmitMode}
        />
      }
    />
  );
}

export function CreatePurchaseOrderWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Purchase Order form...">
      <CreatePurchaseOrderWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
