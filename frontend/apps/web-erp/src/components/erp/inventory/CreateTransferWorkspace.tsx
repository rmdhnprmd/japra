"use client";

import { ArrowRightLeft, FileCheck2, Truck } from "lucide-react";
import { ErpDocumentCreateShell } from "@/components/erp/shared/ErpDocumentCreateShell";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
} from "@/components/erp/shared/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";
import { InventorySubNav } from "./InventorySubNav";
import { TransferLineItemsEditor } from "./TransferLineItemsEditor";
import { TransferRouteSection } from "./TransferRouteSection";
import { TRANSFER_SCOPE_LABELS, useCreateTransferForm } from "./useCreateTransferForm";

export function CreateTransferWorkspace() {
  const form = useCreateTransferForm();
  const { feedback, branchScope, summary } = form;

  return (
    <ErpDocumentCreateShell
      title="Create Branch Transfer"
      description="Create an inter-branch stock transfer (0% markup) at the origin Moving Average Cost via Due From / Due To clearing accounts."
      backHref="/inventory/transfers"
      backLabel="Back to Transfers"
      subNav={<InventorySubNav />}
      feedback={feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading branches and SKU catalog..."
      onSubmit={form.handleSubmit}
      wrapLinesSection={false}
      detailsSection={
        <TransferRouteSection
          isAllBranchesScope={branchScope.isAllBranchesScope}
          activeBranches={branchScope.activeBranches}
          effectiveOriginBranchId={branchScope.effectiveBranchId}
          originBranch={branchScope.effectiveBranch}
          onOriginChange={form.handleOriginChange}
          branchOptions={form.branchOptions}
          destBranchId={form.destBranchId}
          onDestinationChange={form.handleDestinationChange}
          scope={form.scope}
          onScopeChange={form.setScope}
          isCrossUnit={form.isCrossUnit}
          bapKey={form.bapKey}
          onBapKeyChange={form.setBapKey}
          notes={form.notes}
          onNotesChange={form.setNotes}
        />
      }
      linesSection={
        <TransferLineItemsEditor
          lines={form.lines}
          products={form.products}
          productMap={form.productMap}
          originBranchId={branchScope.effectiveBranchId}
          submitting={form.submitting}
          onAddLine={form.addLine}
          onUpdateLine={form.updateLine}
          onRemoveLine={form.removeLine}
        />
      }
      sidebar={
        <ErpDocumentSummarySidebar
          icon={FileCheck2}
          title="Transfer Summary"
          rows={[
            {
              label: "Origin",
              value: branchScope.effectiveBranch ? branchScope.effectiveBranch.name : "—",
            },
            {
              label: "Destination",
              value: form.selectedDestination ? form.selectedDestination.name : "Not selected",
            },
            { label: "Scope", value: TRANSFER_SCOPE_LABELS[form.scope] },
            {
              label: "Items",
              mono: true,
              bold: false,
              value: `${summary.selectedSkuCount} SKU · ${summary.totalQty} ${
                summary.totalQty === 1 ? "unit" : "units"
              }`,
            },
          ]}
          totalSection={
            <>
              <div className="flex items-center justify-between text-sm font-semibold text-ink">
                <span>Est. Clearing Value</span>
                <span>{formatIdr(summary.estimatedValue)}</span>
              </div>
              <p className="mt-1 font-sans text-[11px] text-muted">
                Calculated at 0% markup using the origin branch Moving Average Cost.
              </p>
            </>
          }
          cancelHref="/inventory/transfers"
          actions={
            <ErpButton
              type="submit"
              size="lg"
              rounded="xl"
              fullWidth
              disabled={
                form.submitting || form.products.length === 0 || form.branchOptions.length === 0
              }
              className="gap-2"
            >
              <ArrowRightLeft className="size-3.5" aria-hidden />
              <span>{form.submitting ? "Creating Transfer..." : "Create Transfer"}</span>
            </ErpButton>
          }
          asideNotice={
            <ErpFormAsideNotice icon={Truck} title="Transfer Flow">
              <span className="font-mono text-ink">INTERNAL_UNIT</span> transfers start as Draft
              and are ready to dispatch. Inter-unit and emergency transfers route to the{" "}
              <span className="font-mono text-ink">Approval Inbox</span> first.
            </ErpFormAsideNotice>
          }
        />
      }
    />
  );
}
