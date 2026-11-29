"use client";

import { FileCheck2, FileText, Save, Send, ShieldCheck } from "lucide-react";
import { ErpDocumentCreateShell } from "@/components/erp/shared/ErpDocumentCreateShell";
import {
  ErpDocumentSummarySidebar,
  ErpDocumentTotalsBreakdown,
  ErpFormAsideNotice,
} from "@/components/erp/shared/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { PurchasingSubNav } from "./PurchasingSubNav";
import { SupplierBillDetailsSection } from "./SupplierBillDetailsSection";
import { SupplierBillLineItemsEditor } from "./SupplierBillLineItemsEditor";
import { useCreateSupplierBillForm } from "./useCreateSupplierBillForm";

export function CreateSupplierBillWorkspace() {
  const form = useCreateSupplierBillForm();
  const { feedback, branchScope, totals } = form;
  const submitting = form.submittingMode !== null;

  return (
    <ErpDocumentCreateShell
      title="Create Supplier Bill"
      description="Record multi-item vendor bills with Tax Invoice (Faktur Pajak) numbers and PO references for Finance 3-way match verification."
      backHref="/purchasing/bills"
      backLabel="Back to Supplier Bills"
      subNav={<PurchasingSubNav />}
      feedback={feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading suppliers and purchase orders..."
      onSubmit={form.handleSubmit}
      detailsSection={
        <SupplierBillDetailsSection
          isAllBranchesScope={branchScope.isAllBranchesScope}
          activeBranches={branchScope.activeBranches}
          effectiveBranchId={branchScope.effectiveBranchId}
          effectiveBranch={branchScope.effectiveBranch}
          onBranchChange={branchScope.setManualBranchId}
          dueDate={form.dueDate}
          onDueDateChange={form.handleDueDateChange}
          suppliers={form.suppliers}
          supplierId={form.supplierId}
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
          notes={form.notes}
          onNotesChange={form.setNotes}
        />
      }
      linesSection={
        <SupplierBillLineItemsEditor
          lines={form.lines}
          submitting={submitting}
          idPrefix="bill-line"
          onAddLine={form.addLine}
          onChangeLines={form.setLines}
        />
      }
      sidebar={
        <ErpDocumentSummarySidebar
          icon={FileCheck2}
          title="Bill Summary"
          rows={[
            {
              label: "Branch",
              value: branchScope.effectiveBranch ? branchScope.effectiveBranch.name : "—",
            },
            {
              label: "Supplier",
              value: form.selectedSupplier ? form.selectedSupplier.name : "Not selected",
            },
            {
              label: "Linked PO",
              mono: true,
              bold: false,
              value: form.selectedPo ? form.selectedPo.po_number : "Non-PO",
            },
            {
              label: "Due Date",
              mono: true,
              bold: false,
              value: form.dueDate || "—",
            },
          ]}
          totalSection={
            <ErpDocumentTotalsBreakdown
              subtotal={totals.subtotal}
              tax={totals.tax}
              total={totals.total}
            />
          }
          cancelHref="/purchasing/bills"
          actions={
            <>
              <ErpButton
                type="submit"
                size="lg"
                rounded="xl"
                fullWidth
                disabled={submitting || form.suppliers.length === 0}
                onClick={() => form.setSubmitMode("submit")}
              >
                <Send className="size-3.5" aria-hidden />
                <span>
                  {form.submittingMode === "submit"
                    ? "Creating & Submitting..."
                    : "Save & Submit for 3-Way Match"}
                </span>
              </ErpButton>

              <ErpButton
                type="submit"
                variant="secondary"
                size="lg"
                rounded="xl"
                fullWidth
                disabled={submitting || form.suppliers.length === 0}
                onClick={() => form.setSubmitMode("draft")}
                className="font-semibold"
              >
                <Save className="size-3.5 text-muted" aria-hidden />
                <span>{form.submittingMode === "draft" ? "Saving Draft..." : "Save as Draft"}</span>
              </ErpButton>
            </>
          }
          asideNotice={
            <ErpFormAsideNotice icon={ShieldCheck} title="3-Way Match Handoff">
              Once submitted, the bill enters the Finance / Accountant (
              <span className="inline-flex items-center gap-1 px-0.5 align-text-bottom">
                <FileText className="size-3" aria-hidden />
                <span>AP</span>
              </span>
              ) queue to match PO, GRN, and invoice details before payment disbursement.
            </ErpFormAsideNotice>
          }
        />
      }
    />
  );
}
