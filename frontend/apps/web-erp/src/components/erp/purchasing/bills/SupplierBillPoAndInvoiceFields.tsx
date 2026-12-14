"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import type { ReactNode } from "react";
import { resolvePurchaseOrderBadgeTone } from "@/components/erp/purchasing/orders/purchaseOrdersWorkspaceUtils";
import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface SupplierBillPoAndInvoiceFieldsProps {
  idPrefix: string;
  linkableOrders: PurchaseOrderDto[];
  poId: string;
  selectedPo: PurchaseOrderDto | null;
  archivedPo?: { id: string; poNumber?: string | null } | null;
  poHint?: string;
  dueDateSlot?: ReactNode;
  vendorInvoiceNo: string;
  onVendorInvoiceNoChange: (value: string) => void;
  taxInvoiceNo: string;
  onTaxInvoiceNoChange: (value: string) => void;
  onPoChange: (poId: string) => void;
  onApplyPoLines: (po: PurchaseOrderDto) => void;
  disabled?: boolean;
}

/**
 * Shared Purchase Order link, hairline PO preview strip, and vendor/tax invoice number fields
 * used in both Supplier Bill create and edit Quiet Luxury sheets.
 */
export function SupplierBillPoAndInvoiceFields({
  idPrefix,
  linkableOrders,
  poId,
  selectedPo,
  archivedPo,
  poHint = "Optional. Selecting a PO auto-selects its supplier and prefills line items if empty.",
  dueDateSlot,
  vendorInvoiceNo,
  onVendorInvoiceNoChange,
  taxInvoiceNo,
  onTaxInvoiceNoChange,
  onPoChange,
  onApplyPoLines,
  disabled = false,
}: SupplierBillPoAndInvoiceFieldsProps) {
  const hasArchivedPoFallback = Boolean(
    archivedPo?.id && !linkableOrders.some((po) => po.id === archivedPo.id),
  );

  const invoiceFields = (
    <>
      <ErpFormField
        htmlFor={`${idPrefix}-vendor-invoice-no`}
        label="Vendor Invoice No."
        hint="Optional. Invoice number printed on the supplier's bill."
      >
        <ErpInput
          id={`${idPrefix}-vendor-invoice-no`}
          name="vendor_invoice_no"
          type="text"
          mono
          maxLength={100}
          noMargin
          disabled={disabled}
          placeholder="e.g., INV/SUP/2026/088"
          value={vendorInvoiceNo}
          onChange={(e) => onVendorInvoiceNoChange(e.target.value)}
          className={ERP_SPLIT_INPUT_CLASS}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-tax-invoice-no`}
        label="Tax Invoice (Faktur Pajak) No."
        hint="Optional. Required for PPN input tax credit verification."
      >
        <ErpInput
          id={`${idPrefix}-tax-invoice-no`}
          name="tax_invoice_no"
          type="text"
          mono
          maxLength={100}
          noMargin
          disabled={disabled}
          placeholder="e.g., 010.005-26.12345678"
          value={taxInvoiceNo}
          onChange={(e) => onTaxInvoiceNoChange(e.target.value)}
          className={ERP_SPLIT_INPUT_CLASS}
        />
      </ErpFormField>
    </>
  );

  return (
    <>
      <ErpFormField
        htmlFor={`${idPrefix}-purchase-order-id`}
        label="Link Purchase Order (Optional)"
        className="sm:col-span-2"
        labelAction={
          selectedPo && selectedPo.lines.length > 0 ? (
            <ErpButton
              variant="ghost"
              size="xs"
              disabled={disabled}
              onClick={() => onApplyPoLines(selectedPo)}
              className="px-1.5 text-accent hover:bg-accent/10 hover:text-accent"
            >
              Copy items from PO
            </ErpButton>
          ) : undefined
        }
        hint={poHint}
      >
        <ErpSelect
          id={`${idPrefix}-purchase-order-id`}
          name="purchase_order_id"
          noMargin
          disabled={disabled}
          value={poId}
          onChange={(e) => onPoChange(e.target.value)}
          className={ERP_SPLIT_INPUT_CLASS}
        >
          <option value="">No PO / Non-PO Expense...</option>
          {hasArchivedPoFallback && archivedPo ? (
            <option value={archivedPo.id}>{archivedPo.poNumber ?? "Linked PO"}</option>
          ) : null}
          {linkableOrders.map((po) => (
            <option key={po.id} value={po.id}>
              {po.po_number} — {po.supplier_name ?? "Supplier"} ({formatEnumLabel(po.status)} ·{" "}
              {formatIdr(po.total_amount)})
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>

      {selectedPo ? (
        <div className="sm:col-span-2 space-y-1.5 border-y border-line/70 bg-bg/35 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="font-mono text-[11.5px] font-semibold text-accent">
                {selectedPo.po_number}
              </span>
              {selectedPo.branch_name ? (
                <span className="truncate font-medium text-ink">
                  {selectedPo.branch_name}
                </span>
              ) : null}
            </div>
            <ErpStatusBadge tone={resolvePurchaseOrderBadgeTone(selectedPo.status)}>
              {formatEnumLabel(selectedPo.status)}
            </ErpStatusBadge>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
            <span>
              Order Total{" "}
              <span className="font-mono font-medium text-ink tabular-nums">
                {formatIdr(selectedPo.total_amount)}
              </span>
            </span>
            <span className="font-mono tabular-nums">{selectedPo.lines.length} SKU</span>
            {selectedPo.expected_delivery_date ? (
              <span>
                Expected{" "}
                <span className="font-mono text-ink">
                  {selectedPo.expected_delivery_date}
                </span>
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {dueDateSlot ? (
        <div className="sm:col-span-2 grid gap-x-5 gap-y-4 sm:grid-cols-3">
          {dueDateSlot}
          {invoiceFields}
        </div>
      ) : (
        invoiceFields
      )}
    </>
  );
}
