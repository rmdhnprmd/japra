"use client";

import { PurchasingSupplierField } from "@/components/erp/purchasing/shared/PurchasingSupplierField";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetSummaryStrip } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import type { SupplierBillEditContentProps } from "./SupplierBillEditContent";
import { SupplierBillPoAndInvoiceFields } from "./SupplierBillPoAndInvoiceFields";

type SupplierBillEditVendorSectionProps = Pick<
  SupplierBillEditContentProps,
  | "bill"
  | "suppliers"
  | "branchOrders"
  | "supplierId"
  | "selectedSupplier"
  | "poId"
  | "selectedPo"
  | "vendorInvoiceNo"
  | "taxInvoiceNo"
  | "dueDate"
  | "submitting"
  | "onSupplierChange"
  | "onPoChange"
  | "onApplyPoLines"
  | "onVendorInvoiceNoChange"
  | "onTaxInvoiceNoChange"
  | "onDueDateChange"
>;

export function SupplierBillEditVendorSection({
  bill,
  suppliers,
  branchOrders,
  supplierId,
  selectedSupplier,
  poId,
  selectedPo,
  vendorInvoiceNo,
  taxInvoiceNo,
  dueDate,
  submitting,
  onSupplierChange,
  onPoChange,
  onApplyPoLines,
  onVendorInvoiceNoChange,
  onTaxInvoiceNoChange,
  onDueDateChange,
}: SupplierBillEditVendorSectionProps) {
  const resolvedBranch =
    [bill.branch_code?.trim(), bill.branch_name?.trim()].filter(Boolean).join(" · ") || "—";
  const resolvedCreator = bill.created_by_name?.trim() || "—";

  return (
    <ErpSplitFormSection
      title="Vendor & Invoice Details"
      description="Branch and preparer are fixed on draft bills; update supplier, due date, PO link, and invoice numbers below."
      className="py-6"
    >
      <ErpSheetSummaryStrip
        items={[
          {
            label: "Branch",
            value: resolvedBranch,
          },
          {
            label: "Prepared By",
            value: (
              <span className="inline-flex min-w-0 items-center gap-2">
                <ErpUserAvatar
                  src={bill.created_by_avatar_data_url}
                  name={bill.created_by_name?.trim() || "Creator"}
                  size="xs"
                />
                <span className="truncate">{resolvedCreator}</span>
              </span>
            ),
          },
        ]}
      />

      <div className="mt-5 border-t border-line/70 pt-5">
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          <PurchasingSupplierField
            idPrefix="edit-bill"
            variant="sheet"
            showManageLink={false}
            suppliers={suppliers}
            supplierId={supplierId}
            selectedSupplier={selectedSupplier}
            archivedSupplier={
              bill.supplier_id
                ? {
                    id: bill.supplier_id,
                    code: bill.supplier_code,
                    name: bill.supplier_name,
                  }
                : null
            }
            onSupplierChange={onSupplierChange}
            disabled={submitting}
          />

          <SupplierBillPoAndInvoiceFields
            idPrefix="edit-bill"
            linkableOrders={branchOrders}
            poId={poId}
            selectedPo={selectedPo}
            archivedPo={
              bill.purchase_order_id
                ? {
                    id: bill.purchase_order_id,
                    poNumber: bill.po_number,
                  }
                : null
            }
            poHint="Optional. Link an approved branch Purchase Order or copy its line items into this draft."
            dueDateSlot={
              <ErpFormField
                htmlFor="edit-bill-due-date"
                label="Due Date"
                required
                hint="Required for AP aging schedule."
              >
                <ErpInput
                  id="edit-bill-due-date"
                  name="due_date"
                  type="date"
                  mono
                  required
                  noMargin
                  disabled={submitting}
                  value={dueDate}
                  onChange={(e) => onDueDateChange(e.target.value)}
                  className={`${ERP_SPLIT_INPUT_CLASS} tabular-nums`}
                />
              </ErpFormField>
            }
            vendorInvoiceNo={vendorInvoiceNo}
            onVendorInvoiceNoChange={onVendorInvoiceNoChange}
            taxInvoiceNo={taxInvoiceNo}
            onTaxInvoiceNoChange={onTaxInvoiceNoChange}
            onPoChange={onPoChange}
            onApplyPoLines={onApplyPoLines}
            disabled={submitting}
          />
        </div>
      </div>
    </ErpSplitFormSection>
  );
}
