"use client";

import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { RequisitionCreateSidebar } from "./RequisitionCreateSidebar";
import { RequisitionDetailsSection } from "./RequisitionDetailsSection";
import { RequisitionLineItemsEditor } from "./RequisitionLineItemsEditor";
import { useCreateRequisitionForm } from "./useCreateRequisitionForm";

const ID_PREFIX = "create-pr";

function CreateRequisitionContent() {
  const form = useCreateRequisitionForm();
  const { branchScope } = form;
  const submitting = form.submittingMode !== null;

  return (
    <ErpSplitCreateShell
      title="New Purchase Requisition"
      description="Request inventory or operational procurement from your branch/department and route for budget approval."
      backHref="/purchasing/requisitions"
      backLabel="Back to Requisitions"
      subNav={<PurchasingSubNav />}
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading SKU catalog and suppliers..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <RequisitionDetailsSection
            idPrefix={ID_PREFIX}
            isAllBranchesScope={branchScope.isAllBranchesScope}
            activeBranches={branchScope.activeBranches}
            effectiveBranchId={branchScope.effectiveBranchId}
            effectiveBranch={branchScope.effectiveBranch}
            onBranchChange={branchScope.setManualBranchId}
            priority={form.priority}
            onPriorityChange={form.setPriority}
            neededByDate={form.neededByDate}
            onNeededByDateChange={form.setNeededByDate}
            department={form.department}
            onDepartmentChange={form.setDepartment}
            justification={form.justification}
            onJustificationChange={form.setJustification}
            disabled={submitting}
          />

          <RequisitionLineItemsEditor
            idPrefix={ID_PREFIX}
            lines={form.lines}
            products={form.products}
            suppliers={form.suppliers}
            disabled={submitting}
            onAddLine={form.addLine}
            onUpdateLine={form.updateLine}
            onRemoveLine={form.removeLine}
          />

          <ErpSplitNotesSection
            id={`${ID_PREFIX}-notes`}
            title="Additional Notes"
            description="Optional internal remarks for the purchasing team or approver."
            label="Notes"
            maxLength={500}
            rows={2}
            placeholder="e.g., Coordinate delivery schedule with warehouse supervisor..."
            value={form.notes}
            onChange={form.setNotes}
            disabled={submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <RequisitionCreateSidebar
          user={branchScope.context?.user}
          branch={branchScope.effectiveBranch}
          priority={form.priority}
          neededByDate={form.neededByDate}
          department={form.department}
          selectedItemCount={form.selectedItemCount}
          totalQty={form.totals.totalQty}
          estimatedTotal={form.totals.estimatedTotal}
          canSubmit={form.products.length > 0}
          submittingMode={form.submittingMode}
          onSelectSubmitMode={form.setSubmitMode}
        />
      }
    />
  );
}

export function CreateRequisitionWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Purchase Requisition form...">
      <CreateRequisitionContent />
    </ErpSuspenseBoundary>
  );
}
