"use client";

import { FileCheck2, Save, Send, Truck } from "lucide-react";
import { ErpCreatorSignatureNoticeBox } from "@/components/erp/shared/documents/ErpCreatorSignatureNoticeBox";
import {
  ErpDocumentSummarySidebar,
  ErpDocumentTotalsBreakdown,
  ErpFormAsideNotice,
} from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpEmptyProductCatalogCallout } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { PurchasingDocumentCreateShell } from "@/components/erp/purchasing/shared/PurchasingDocumentCreateShell";
import { PurchaseOrderDetailsSection } from "./PurchaseOrderDetailsSection";
import { PurchaseOrderLineItemsEditor } from "./PurchaseOrderLineItemsEditor";
import { useCreatePurchaseOrderForm } from "./useCreatePurchaseOrderForm";

export function CreatePurchaseOrderWorkspace() {
  const form = useCreatePurchaseOrderForm();
  const { feedback, branchScope, totals } = form;
  const submitting = form.submittingMode !== null;
  const user = branchScope.context?.user;

  return (
    <PurchasingDocumentCreateShell
      title="Create Purchase Order"
      description="Create a multi-item purchase order with target branch, supplier, delivery date, unit prices, and estimated PPN."
      backHref="/purchasing/orders"
      backLabel="Back to Purchase Orders"
      feedback={feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading suppliers and SKU catalog..."
      onSubmit={form.handleSubmit}
      detailsSection={
        <PurchaseOrderDetailsSection
          isAllBranchesScope={branchScope.isAllBranchesScope}
          activeBranches={branchScope.activeBranches}
          effectiveBranchId={branchScope.effectiveBranchId}
          effectiveBranch={branchScope.effectiveBranch}
          onBranchChange={branchScope.setManualBranchId}
          deliveryDate={form.deliveryDate}
          onDeliveryDateChange={form.setDeliveryDate}
          suppliers={form.suppliers}
          supplierId={form.supplierId}
          selectedSupplier={form.selectedSupplier}
          onSupplierChange={form.setSupplierId}
          notes={form.notes}
          onNotesChange={form.setNotes}
        />
      }
      linesSection={
        form.products.length === 0 ? (
          <ErpEmptyProductCatalogCallout />
        ) : (
          <PurchaseOrderLineItemsEditor
            lines={form.lines}
            products={form.products}
            branchId={branchScope.effectiveBranchId}
            submitting={submitting}
            idPrefix="create-po"
            showLineNotes
            onAddLine={form.addLine}
            onUpdateLine={form.updateLine}
            onRemoveLine={form.removeLine}
          />
        )
      }
      sidebar={
        <ErpDocumentSummarySidebar
          icon={FileCheck2}
          title="Order Summary"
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
              label: "Items",
              mono: true,
              bold: false,
              value: `${form.selectedItemCount} SKU · ${totals.totalQty} ${
                totals.totalQty === 1 ? "unit" : "units"
              }`,
            },
          ]}
          totalSection={
            <ErpDocumentTotalsBreakdown
              subtotal={totals.subtotal}
              tax={totals.tax}
              total={totals.total}
            />
          }
          cancelHref="/purchasing/orders"
          actions={
            <>
              <ErpButton
                type="submit"
                size="lg"
                rounded="xl"
                fullWidth
                disabled={
                  submitting || form.products.length === 0 || form.suppliers.length === 0
                }
                onClick={() => form.setSubmitMode("submit")}
                className="gap-2"
              >
                <Send className="size-3.5" aria-hidden />
                <span>
                  {form.submittingMode === "submit"
                    ? "Creating & Submitting..."
                    : "Save & Submit for Approval"}
                </span>
              </ErpButton>

              <ErpButton
                type="submit"
                variant="secondary"
                size="lg"
                rounded="xl"
                fullWidth
                disabled={
                  submitting || form.products.length === 0 || form.suppliers.length === 0
                }
                onClick={() => form.setSubmitMode("draft")}
                className="gap-2 font-semibold"
              >
                <Save className="size-3.5 text-muted" aria-hidden />
                <span>{form.submittingMode === "draft" ? "Saving Draft..." : "Save as Draft"}</span>
              </ErpButton>
            </>
          }
          asideNotice={
            <ErpFormAsideNotice icon={Truck} title="Purchasing Flow">
              Draft POs can still be edited or cancelled. Once{" "}
              <span className="font-mono text-ink">APPROVED</span> in the Approval Inbox, you can
              print the official PDF, send it to the supplier via email or WhatsApp, and record goods
              receipt (GRN).
            </ErpFormAsideNotice>
          }
        >
          <ErpCreatorSignatureNoticeBox
            user={user}
            title="PO Creator Signature"
            missingDescription="Set up your signature in Settings to attach it automatically to draft and submitted POs."
          />
        </ErpDocumentSummarySidebar>
      }
    />
  );
}
