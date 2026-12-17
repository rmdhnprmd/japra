"use client";

import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { InventorySubNav } from "../InventorySubNav";
import { AdjustmentHeaderSection } from "./AdjustmentHeaderSection";
import { AdjustmentLinesEditor } from "./AdjustmentLinesEditor";
import { AdjustmentSummarySidebar } from "./AdjustmentSummarySidebar";
import { useCreateAdjustmentForm } from "./useCreateAdjustmentForm";

export function CreateAdjustmentWorkspace() {
  const form = useCreateAdjustmentForm();
  const { branchScope, summary, reasonMeta } = form;

  return (
    <ErpSplitCreateShell
      title="New Stock Adjustment"
      description="Create a reason-coded inventory adjustment or write-off routed through Approval Inbox into perpetual stock & GL."
      backHref="/inventory/adjustments"
      backLabel="Back to Adjustments"
      subNav={<InventorySubNav />}
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading branch products..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <AdjustmentHeaderSection
            isAllBranchesScope={branchScope.isAllBranchesScope}
            activeBranches={branchScope.activeBranches}
            effectiveBranchId={branchScope.effectiveBranchId}
            effectiveBranch={branchScope.effectiveBranch}
            onBranchChange={branchScope.setManualBranchId}
            adjustmentDate={form.adjustmentDate}
            onAdjustmentDateChange={form.setAdjustmentDate}
            reasonCode={form.reasonCode}
            onReasonCodeChange={form.setReasonCode}
            disabled={form.submitting}
          />

          <AdjustmentLinesEditor
            lines={form.lines}
            products={form.products}
            productMap={form.productMap}
            batches={form.batches}
            bins={form.bins}
            branchId={branchScope.effectiveBranchId}
            direction={reasonMeta.direction}
            submitting={form.submitting}
            onAddLine={form.addLine}
            onUpdateLine={form.updateLine}
            onRemoveLine={form.removeLine}
          />

          <ErpSplitNotesSection
            id="adj-notes"
            title="Adjustment Notes"
            description="Explain root cause or reference incident/inspection details for approvers."
            label="Reason & Inspection Notes"
            maxLength={500}
            rows={3}
            placeholder="e.g., Water leak in rack B2 damaged outer cartons."
            value={form.notes}
            onChange={form.setNotes}
            disabled={form.submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <AdjustmentSummarySidebar
          branch={branchScope.effectiveBranch}
          adjustmentDate={form.adjustmentDate}
          reasonCode={form.reasonCode}
          lineCount={form.lines.length}
          summary={summary}
          submitAfterCreate={form.submitAfterCreate}
          onSubmitAfterCreateChange={form.setSubmitAfterCreate}
          submitting={form.submitting}
        />
      }
    />
  );
}
