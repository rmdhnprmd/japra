"use client";

import type { ProductDto, PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { PurchasingSupplierField } from "@/components/erp/purchasing/shared/PurchasingSupplierField";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpSheetSummaryStrip,
  ErpSheetTotalsSummary,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { PurchaseOrderLineItemsSheetSection } from "./PurchaseOrderLineItemsSheetSection";
import type { DraftPoLineState, DraftPoTotals } from "./purchaseOrderLineUtils";

interface PurchaseOrderEditContentProps {
  order: PurchaseOrderDto;
  suppliers: SupplierDto[];
  products: ProductDto[];
  supplierId: string;
  selectedSupplier: SupplierDto | null;
  deliveryDate: string;
  notes: string;
  lines: DraftPoLineState[];
  totals: DraftPoTotals;
  itemsSummary: string;
  submitting: boolean;
  onSupplierChange: (supplierId: string) => void;
  onDeliveryDateChange: (value: string) => void;
  onNotesChange: (value: string) => void;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<DraftPoLineState>) => void;
  onRemoveLine: (key: string) => void;
}

export function PurchaseOrderEditContent({
  order,
  suppliers,
  products,
  supplierId,
  selectedSupplier,
  deliveryDate,
  notes,
  lines,
  totals,
  itemsSummary,
  submitting,
  onSupplierChange,
  onDeliveryDateChange,
  onNotesChange,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: PurchaseOrderEditContentProps) {
  const resolvedBranch = order.branch_name?.trim() || "—";
  const resolvedCreator = order.created_by_name?.trim() || "—";

  return (
    <ErpSplitFormCanvas className="px-5 py-6 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
      <ErpSplitFormSection
        title="Supplier & Delivery"
        description="Receiving branch and preparer are fixed on draft orders; update vendor and delivery schedule below."
        className="py-6"
      >
        <ErpSheetSummaryStrip
          items={[
            {
              label: "Receiving Branch",
              value: resolvedBranch,
            },
            {
              label: "Prepared By",
              value: (
                <span className="inline-flex min-w-0 items-center gap-2">
                  <ErpUserAvatar
                    src={order.created_by_avatar_data_url}
                    name={order.created_by_name?.trim() || "Creator"}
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
              idPrefix="edit-po"
              variant="sheet"
              showManageLink={false}
              suppliers={suppliers}
              supplierId={supplierId}
              selectedSupplier={selectedSupplier}
              archivedSupplier={
                order.supplier_id
                  ? {
                      id: order.supplier_id,
                      code: order.supplier_code,
                      name: order.supplier_name,
                    }
                  : null
              }
              onSupplierChange={onSupplierChange}
              disabled={submitting}
            />

            <ErpFormField htmlFor="edit-po-delivery-date" label="Expected Delivery Date">
              <ErpInput
                id="edit-po-delivery-date"
                name="expected_delivery_date"
                type="date"
                noMargin
                disabled={submitting}
                value={deliveryDate}
                onChange={(e) => onDeliveryDateChange(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </div>
        </div>
      </ErpSplitFormSection>

      <PurchaseOrderLineItemsSheetSection
        idPrefix="edit-po"
        title="Order Items"
        description="Update SKUs, quantities, UoM, unit prices, and PPN rates."
        lines={lines}
        products={products}
        branchId={order.branch_id}
        submitting={submitting}
        showLineNotes={false}
        onAddLine={onAddLine}
        onUpdateLine={onUpdateLine}
        onRemoveLine={onRemoveLine}
      />

      <ErpSplitNotesSection
        id="edit-po-notes"
        title="Notes & Delivery Instructions"
        description="Optional. Printed on the Purchase Order and visible to the receiving warehouse."
        label="Instructions"
        placeholder="e.g., Deliver before 15:00; include packing slip and COA on arrival."
        maxLength={500}
        rows={3}
        value={notes}
        onChange={onNotesChange}
        disabled={submitting}
        className="py-6"
      />

      <ErpSheetTotalsSummary
        subtotal={totals.subtotal}
        tax={totals.tax}
        total={totals.total}
        taxLabel="Estimated PPN"
        totalLabel="Grand Total"
        itemsSummary={itemsSummary}
      />
    </ErpSplitFormCanvas>
  );
}
