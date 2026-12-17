"use client";

import { AnalyticDimensionSelectors } from "@/components/erp/finance/shared/AnalyticDimensionSelectors";
import { CurrencyRateSelector } from "@/components/erp/finance/shared/CurrencyRateSelector";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { PurchasingWithholdingSection } from "@/components/erp/purchasing/shared/PurchasingWithholdingSection";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { SupplierBillDetailsSection } from "./SupplierBillDetailsSection";
import { SupplierBillLineItemsEditor } from "./SupplierBillLineItemsEditor";
import { SupplierBillSummarySidebar } from "./SupplierBillSummarySidebar";
import { useCreateSupplierBillForm } from "./useCreateSupplierBillForm";

const ID_PREFIX = "create-bill";

function CreateSupplierBillWorkspaceContent() {
  const form = useCreateSupplierBillForm();
  const { branchScope } = form;
  const submitting = form.submittingMode !== null;

  return (
    <ErpSplitCreateShell
      title="Create Supplier Bill"
      description="Record multi-item vendor bills with Tax Invoice (Faktur Pajak) numbers and PO references for Finance 3-way match verification."
      backHref="/purchasing/bills"
      backLabel="Back to Supplier Bills"
      subNav={<PurchasingSubNav />}
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading suppliers and purchase orders..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <SupplierBillDetailsSection
            idPrefix={ID_PREFIX}
            isAllBranchesScope={branchScope.isAllBranchesScope}
            activeBranches={branchScope.activeBranches}
            effectiveBranchId={branchScope.effectiveBranchId}
            effectiveBranch={branchScope.effectiveBranch}
            onBranchChange={branchScope.setManualBranchId}
            dueDate={form.dueDate}
            onDueDateChange={form.handleDueDateChange}
            suppliers={form.suppliers}
            supplierId={form.supplierId}
            selectedSupplier={form.selectedSupplier}
            onSupplierChange={form.handleSupplierChange}
            linkableOrders={form.linkableOrders}
            poId={form.poId}
            selectedPo={form.selectedPo}
            onPoChange={form.handlePoChange}
            onApplyPoLines={form.applyPoLines}
            vendorInvoiceNo={form.vendorInvoiceNo}
            onVendorInvoiceNoChange={form.setVendorInvoiceNo}
            taxInvoiceNo={form.taxInvoiceNo}
            onTaxInvoiceNoChange={form.setTaxInvoiceNo}
            attachmentFile={form.attachmentFile}
            onAttachmentFileChange={form.setAttachmentFile}
            disabled={submitting}
          />

          <SupplierBillLineItemsEditor
            variant="sheet"
            idPrefix={ID_PREFIX}
            title="Bill Line Items"
            description="Add 1–100 bill lines with quantity, unit price, PPN rate, CapEx category, and optional project tag."
            lines={form.lines}
            projects={form.projects}
            submitting={submitting}
            onAddLine={form.addLine}
            onUpdateLine={form.updateLine}
            onRemoveLine={form.removeLine}
          />

          <ErpSplitFormSection
            title="Currency, PPN Creditability & Dimensions"
            description="Configure transaction currency, SPT Masa PPN 1111 creditability, and GL analytic tags."
          >
            <div className="space-y-4">
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isVatCreditable}
                  onChange={(e) => form.setIsVatCreditable(e.target.checked)}
                  disabled={submitting}
                  className="h-4 w-4 rounded border-border"
                />
                <span>PPN Masukan dapat dikreditkan (SPT Masa PPN 1111)</span>
              </label>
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

          <PurchasingWithholdingSection
            idPrefix={`${ID_PREFIX}-pph`}
            hasNpwp={Boolean(form.selectedSupplier?.tax_id_npwp?.trim())}
            supplierNpwp={form.selectedSupplier?.tax_id_npwp}
            defaultDpp={form.totals.subtotal}
            grossAmount={form.totals.total}
            value={form.pph}
            onChange={form.setPph}
            disabled={submitting}
            netLabel="Net AP Payable After PPh"
          />

          <ErpSplitNotesSection
            id={`${ID_PREFIX}-notes`}
            title="Notes & Verification Remarks"
            description="Optional. Shared with Finance / Accountant during 3-way match verification."
            label="Verification Remarks"
            maxLength={500}
            rows={3}
            placeholder="Additional notes for Finance / 3-way match..."
            value={form.notes}
            onChange={form.setNotes}
            disabled={submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <SupplierBillSummarySidebar
          branch={branchScope.effectiveBranch}
          supplier={form.selectedSupplier}
          selectedPo={form.selectedPo}
          vendorInvoiceNo={form.vendorInvoiceNo}
          taxInvoiceNo={form.taxInvoiceNo}
          dueDate={form.dueDate}
          validLineCount={form.validLineCount}
          totals={form.totals}
          canSubmit={form.suppliers.length > 0}
          submittingMode={form.submittingMode}
          onSelectSubmitMode={form.setSubmitMode}
        />
      }
    />
  );
}

export function CreateSupplierBillWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Supplier Bill form...">
      <CreateSupplierBillWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
