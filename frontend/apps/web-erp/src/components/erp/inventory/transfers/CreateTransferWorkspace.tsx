"use client";

import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { InventorySubNav } from "../InventorySubNav";
import { TransferLineItemsEditor } from "./TransferLineItemsEditor";
import { TransferRouteSection } from "./TransferRouteSection";
import { TransferSummarySidebar } from "./TransferSummarySidebar";
import { useCreateTransferForm } from "./useCreateTransferForm";

export function CreateTransferWorkspace() {
  const form = useCreateTransferForm();
  const { feedback, branchScope, summary } = form;
  const canSubmit = form.products.length > 0 && form.branchOptions.length > 0;

  return (
    <ErpSplitCreateShell
      title="Create Branch Transfer"
      description="Create an inter-branch stock transfer (0% markup) at the origin Moving Average Cost via Due From / Due To clearing accounts."
      backHref="/inventory/transfers"
      backLabel="Back to Transfers"
      subNav={<InventorySubNav />}
      feedback={feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading branches and SKU catalog..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <TransferRouteSection
            isAllBranchesScope={branchScope.isAllBranchesScope}
            activeBranches={branchScope.activeBranches}
            effectiveOriginBranchId={branchScope.effectiveBranchId}
            originBranch={branchScope.effectiveBranch}
            onOriginChange={form.handleOriginChange}
            branchOptions={form.branchOptions}
            destBranchId={form.destBranchId}
            selectedDestination={form.selectedDestination}
            onDestinationChange={form.handleDestinationChange}
            scope={form.scope}
            onScopeChange={form.setScope}
            isCrossUnit={form.isCrossUnit}
            bapKey={form.bapKey}
            onBapKeyChange={form.setBapKey}
            disabled={form.submitting}
          />

          <TransferLineItemsEditor
            lines={form.lines}
            products={form.products}
            productMap={form.productMap}
            batches={form.batches}
            bins={form.bins}
            originBranchId={branchScope.effectiveBranchId}
            submitting={form.submitting}
            onAddLine={form.addLine}
            onUpdateLine={form.updateLine}
            onRemoveLine={form.removeLine}
          />

          <ErpSplitNotesSection
            id="create-trf-notes"
            title="Transfer Notes"
            description="Optional. Recorded on the transfer docket and visible to origin and destination teams."
            label="Shipping & Handling Notes"
            maxLength={500}
            rows={3}
            placeholder="e.g., Weekend stock replenishment for the destination branch."
            value={form.notes}
            onChange={form.setNotes}
            disabled={form.submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <TransferSummarySidebar
          originBranch={branchScope.effectiveBranch}
          selectedDestination={form.selectedDestination}
          scope={form.scope}
          isCrossUnit={form.isCrossUnit}
          bapKey={form.bapKey}
          lineCount={form.lines.length}
          summary={summary}
          canSubmit={canSubmit}
          submitting={form.submitting}
        />
      }
    />
  );
}
