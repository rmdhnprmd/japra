"use client";

import type { PurchaseOrderDto, SupplierBillDto, SupplierDto } from "@japra/api-contract";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpSheetTotalsSummary } from "@/components/erp/shared/overlays/ErpSheetModal";
import { SupplierBillLineItemsEditor } from "./SupplierBillLineItemsEditor";
import { SupplierBillEditVendorSection } from "./SupplierBillEditVendorSection";
import type { DraftBillLineState, DraftBillTotals } from "./supplierBillLineUtils";

export interface SupplierBillEditContentProps {
  bill: SupplierBillDto;
  suppliers: SupplierDto[];
  branchOrders: PurchaseOrderDto[];
  supplierId: string;
  selectedSupplier: SupplierDto | null;
  poId: string;
  selectedPo: PurchaseOrderDto | null;
  vendorInvoiceNo: string;
  taxInvoiceNo: string;
  dueDate: string;
  notes: string;
  lines: DraftBillLineState[];
  totals: DraftBillTotals;
  itemsSummary: string;
  submitting: boolean;
  onSupplierChange: (supplierId: string) => void;
  onPoChange: (poId: string) => void;
  onApplyPoLines: (po: PurchaseOrderDto) => void;
  onVendorInvoiceNoChange: (value: string) => void;
  onTaxInvoiceNoChange: (value: string) => void;
  onDueDateChange: (value: string) => void;
  onNotesChange: (value: string) => void;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<DraftBillLineState>) => void;
  onRemoveLine: (key: string) => void;
}

export function SupplierBillEditContent(props: SupplierBillEditContentProps) {
  const {
    notes,
    lines,
    totals,
    itemsSummary,
    submitting,
    onNotesChange,
    onAddLine,
    onUpdateLine,
    onRemoveLine,
  } = props;

  return (
    <ErpSplitFormCanvas className="px-5 py-6 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
      <SupplierBillEditVendorSection {...props} />

      <SupplierBillLineItemsEditor
        variant="sheet"
        idPrefix="edit-bill"
        title="Bill Line Items"
        description="Update line descriptions, quantities, unit prices, and PPN rates."
        lines={lines}
        submitting={submitting}
        onAddLine={onAddLine}
        onUpdateLine={onUpdateLine}
        onRemoveLine={onRemoveLine}
      />

      <ErpSplitNotesSection
        id="edit-bill-notes"
        title="Notes & AP Instructions"
        description="Optional. Visible to Accounting during 3-way match verification."
        label="Notes"
        placeholder="e.g., Invoice matches GRN delivery; partial tax invoice attached."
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
