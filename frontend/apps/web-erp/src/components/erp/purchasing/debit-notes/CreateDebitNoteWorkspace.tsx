"use client";

import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { DebitNoteDetailsSection } from "./DebitNoteDetailsSection";
import { DebitNoteLineItemsEditor } from "./DebitNoteLineItemsEditor";
import { DebitNoteSummarySidebar } from "./DebitNoteSummarySidebar";
import { validateDebitNoteDraftLines } from "./debitNoteLineUtils";
import { useCreateDebitNoteForm } from "./useCreateDebitNoteForm";

const ID_PREFIX = "create-dn";

function CreateDebitNoteWorkspaceContent() {
  const form = useCreateDebitNoteForm();
  const { branchScope } = form;
  const submitting = form.submittingMode !== null;

  const hasValidLines =
    validateDebitNoteDraftLines(form.lines, form.returnType) === null;

  return (
    <ErpSplitCreateShell
      title="Create Debit Note"
      description="Create a purchase return or vendor price-adjustment Debit Note linked to a Supplier Bill or as standalone supplier credit."
      backHref="/purchasing/debit-notes"
      backLabel="Back to Debit Notes"
      subNav={<PurchasingSubNav />}
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading suppliers, bills, GRNs, and SKU catalog..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <DebitNoteDetailsSection
            idPrefix={ID_PREFIX}
            isAllBranchesScope={branchScope.isAllBranchesScope}
            branches={branchScope.activeBranches}
            effectiveBranchId={branchScope.effectiveBranchId}
            effectiveBranch={branchScope.effectiveBranch}
            onBranchChange={branchScope.setManualBranchId}
            suppliers={form.suppliers}
            supplierId={form.supplierId}
            selectedSupplier={form.selectedSupplier}
            onSupplierChange={form.handleSupplierChange}
            returnType={form.returnType}
            onReturnTypeChange={form.setReturnType}
            bills={form.filteredBills}
            supplierBillId={form.supplierBillId}
            selectedBill={form.selectedBill}
            onBillChange={form.handleBillChange}
            onLoadBillLines={form.handleLoadBillLines}
            grns={form.filteredGrns}
            grnId={form.grnId}
            onGrnChange={form.setGrnId}
            reason={form.reason}
            onReasonChange={form.setReason}
            disabled={submitting}
          />

          <DebitNoteLineItemsEditor
            idPrefix={ID_PREFIX}
            returnType={form.returnType}
            lines={form.lines}
            products={form.products}
            branchId={branchScope.effectiveBranchId}
            submitting={submitting}
            onAddLine={form.addLine}
            onUpdateLine={form.updateLine}
            onRemoveLine={form.removeLine}
          />

          <ErpSplitNotesSection
            id={`${ID_PREFIX}-notes`}
            title="Internal Notes"
            description="Optional. Printed on the Debit Note and visible to warehouse and finance teams."
            label="Notes"
            placeholder="Warehouse dispatch instruction, vendor RMA reference, or AP reconciliation note..."
            value={form.notes}
            onChange={form.setNotes}
            disabled={submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <DebitNoteSummarySidebar
          user={branchScope.context?.user}
          branch={branchScope.effectiveBranch}
          selectedSupplier={form.selectedSupplier}
          selectedBill={form.selectedBill}
          returnType={form.returnType}
          reason={form.reason}
          hasValidLines={hasValidLines}
          lineCount={form.lines.length}
          selectedSkuCount={form.selectedSkuCount}
          totals={form.totals}
          canSubmit={form.suppliers.length > 0}
          submittingMode={form.submittingMode}
          onSelectSubmitMode={form.setSubmitMode}
        />
      }
    />
  );
}

export function CreateDebitNoteWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Debit Note form...">
      <CreateDebitNoteWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
