"use client";

import { CreditNoteDetailsSection } from "@/components/erp/sales/credit-notes/CreditNoteDetailsSection";
import { CreditNoteLineItemsEditor } from "@/components/erp/sales/credit-notes/CreditNoteLineItemsEditor";
import { CreditNoteSummarySidebar } from "@/components/erp/sales/credit-notes/CreditNoteSummarySidebar";
import { SalesDocumentCreateShell } from "@/components/erp/sales/shared/SalesDocumentCreateShell";
import { useCreateCreditNoteForm } from "@/components/erp/sales/credit-notes/useCreateCreditNoteForm";

export function CreateCreditNoteWorkspace() {
  const form = useCreateCreditNoteForm();
  const { branchScope } = form;

  return (
    <SalesDocumentCreateShell
      title="Create Credit Note"
      description="Create a multi-line Credit Note draft for a customer invoice with return condition, SKU, unit credit amount, and PPN."
      backHref="/sales/credit-notes"
      backLabel="Back to Credit Notes"
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading creditable invoices and SKU catalog..."
      onSubmit={form.handleSubmit}
      detailsSection={
        <CreditNoteDetailsSection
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
          notes={form.notes}
          onNotesChange={form.setNotes}
        />
      }
      itemsSection={
        <CreditNoteLineItemsEditor
          lines={form.lines}
          products={form.products}
          branchId={branchScope.effectiveBranchId}
          submitting={form.submittingMode !== null}
          onAddLine={form.addLine}
          onUpdateLine={form.updateLine}
          onRemoveLine={form.removeLine}
        />
      }
      sidebar={
        <CreditNoteSummarySidebar
          branch={branchScope.effectiveBranch}
          selectedInvoice={form.selectedInvoice}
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
