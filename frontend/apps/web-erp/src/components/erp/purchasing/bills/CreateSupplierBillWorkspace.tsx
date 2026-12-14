"use client";

import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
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
            description="Add 1–100 bill lines with quantity, unit price, and PPN rate."
            lines={form.lines}
            submitting={submitting}
            onAddLine={form.addLine}
            onUpdateLine={form.updateLine}
            onRemoveLine={form.removeLine}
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
