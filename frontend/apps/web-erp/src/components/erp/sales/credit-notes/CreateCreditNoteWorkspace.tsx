"use client";

import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { CreditNoteDetailsSection } from "@/components/erp/sales/credit-notes/CreditNoteDetailsSection";
import { CreditNoteLineItemsEditor } from "@/components/erp/sales/credit-notes/CreditNoteLineItemsEditor";
import { CreditNoteSummarySidebar } from "@/components/erp/sales/credit-notes/CreditNoteSummarySidebar";
import { useCreateCreditNoteForm } from "@/components/erp/sales/credit-notes/useCreateCreditNoteForm";
import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";

const ID_PREFIX = "create-cn";

export function CreateCreditNoteWorkspace() {
  const form = useCreateCreditNoteForm();
  const { branchScope } = form;
  const submitting = form.submittingMode !== null;

  const hasValidLines =
    form.lines.length > 0 &&
    form.lines.every(
      (line) =>
        (Number(line.qty) || 0) > 0 &&
        !Number.isNaN(Number(line.unit_price)) &&
        Number(line.unit_price) >= 0,
    );

  return (
    <ErpSplitCreateShell
      title="Create Credit Note"
      description="Create a multi-line Credit Note draft for a customer invoice with return condition, SKU, unit credit amount, and PPN."
      backHref="/sales/credit-notes"
      backLabel="Back to Credit Notes"
      subNav={<SalesSubNav />}
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading creditable invoices and SKU catalog..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <CreditNoteDetailsSection
            idPrefix={ID_PREFIX}
            isAllBranchesScope={branchScope.isAllBranchesScope}
            branches={branchScope.activeBranches}
            effectiveBranchId={branchScope.effectiveBranchId}
            effectiveBranch={branchScope.effectiveBranch}
            onBranchChange={branchScope.setManualBranchId}
            invoices={form.invoices}
            salesInvoiceId={form.salesInvoiceId}
            selectedInvoice={form.selectedInvoice}
            onInvoiceChange={form.setSalesInvoiceId}
            draftTotal={form.totals.total}
            reason={form.reason}
            onReasonChange={form.setReason}
            disabled={submitting}
          />

          <CreditNoteLineItemsEditor
            idPrefix={ID_PREFIX}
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
            description="Optional. Printed on the Credit Note and visible to warehouse and finance teams."
            label="Notes"
            placeholder="Warehouse inspection notes, RMA reference, or AR reconciliation remark..."
            value={form.notes}
            onChange={form.setNotes}
            disabled={submitting}
          />
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <CreditNoteSummarySidebar
          user={branchScope.context?.user}
          branch={branchScope.effectiveBranch}
          selectedInvoice={form.selectedInvoice}
          reason={form.reason}
          hasValidLines={hasValidLines}
          lineCount={form.lines.length}
          selectedSkuCount={form.selectedSkuCount}
          totals={form.totals}
          canSubmit={form.invoices.length > 0}
          submittingMode={form.submittingMode}
          onSelectSubmitMode={form.setSubmitMode}
        />
      }
    />
  );
}
