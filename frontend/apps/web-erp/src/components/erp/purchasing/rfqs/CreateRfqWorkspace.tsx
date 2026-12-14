"use client";

import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { RfqCreateSidebar } from "./RfqCreateSidebar";
import { RfqDetailsSection } from "./RfqDetailsSection";
import { RfqLineItemsEditor } from "./RfqLineItemsEditor";
import { RfqVendorSelector } from "./RfqVendorSelector";
import { useCreateRfqForm } from "./useCreateRfqForm";

const ID_PREFIX = "create-rfq";

function CreateRfqContent() {
  const form = useCreateRfqForm();
  const { branchScope } = form;
  const submitting = form.submittingMode !== null;

  return (
    <ErpSplitCreateShell
      title="Create Request for Quotation"
      description="Issue a competitive RFQ to multiple suppliers, collect line quotes, compare offers side by side, and award directly to a PO."
      backHref="/purchasing/rfqs"
      backLabel="Back to RFQs"
      subNav={<PurchasingSubNav />}
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading suppliers and SKU catalog..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <RfqDetailsSection
            idPrefix={ID_PREFIX}
            sourcePr={form.sourcePr}
            isAllBranchesScope={branchScope.isAllBranchesScope}
            activeBranches={branchScope.activeBranches}
            effectiveBranchId={branchScope.effectiveBranchId}
            effectiveBranch={branchScope.effectiveBranch}
            onBranchChange={branchScope.setManualBranchId}
            title={form.title}
            onTitleChange={form.setTitle}
            deadline={form.deadline}
            onDeadlineChange={form.setDeadline}
            disabled={submitting}
          />

          <RfqVendorSelector
            suppliers={form.suppliers}
            selectedSupplierIds={form.selectedSupplierIds}
            disabled={submitting}
            onToggleSupplier={form.toggleSupplier}
          />

          <RfqLineItemsEditor
            idPrefix={ID_PREFIX}
            lines={form.lines}
            products={form.products}
            disabled={submitting}
            onAddLine={form.addLine}
            onUpdateLine={form.updateLine}
            onRemoveLine={form.removeLine}
          />

          <ErpSplitNotesSection
            id={`${ID_PREFIX}-notes`}
            title="RFQ Instructions & Terms"
            description="Optional delivery terms, packaging requirements, or payment expectations included on the RFQ PDF."
            label="Notes"
            maxLength={500}
            rows={2}
            placeholder="e.g., Prices must include delivery to branch warehouse and validity of 14 days..."
            value={form.notes}
            onChange={form.setNotes}
            disabled={submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <RfqCreateSidebar
          user={branchScope.context?.user}
          branch={branchScope.effectiveBranch}
          title={form.title}
          deadline={form.deadline}
          sourcePrNumber={form.sourcePr?.pr_number}
          invitedCount={form.selectedSupplierIds.length}
          lineCount={form.selectedItemCount}
          estimatedTargetTotal={form.estimatedTargetTotal}
          canSubmit={form.products.length > 0 && form.suppliers.length > 0}
          submittingMode={form.submittingMode}
          onSelectSubmitMode={form.setSubmitMode}
        />
      }
    />
  );
}

export function CreateRfqWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading RFQ form...">
      <CreateRfqContent />
    </ErpSuspenseBoundary>
  );
}
