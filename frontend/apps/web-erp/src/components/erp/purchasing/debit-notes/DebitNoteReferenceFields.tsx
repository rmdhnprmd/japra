"use client";

import type {
  DebitNoteReturnType,
  GoodsReceivedNoteDto,
  SupplierBillDto,
} from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpButton,
  ErpFormField,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface DebitNoteReferenceFieldsProps {
  idPrefix: string;
  returnType: DebitNoteReturnType;
  bills: SupplierBillDto[];
  supplierBillId: string;
  selectedBill: SupplierBillDto | null;
  onBillChange: (billId: string) => void;
  onLoadBillLines: () => void;
  grns: GoodsReceivedNoteDto[];
  grnId: string;
  onGrnChange: (grnId: string) => void;
  disabled?: boolean;
}

export function DebitNoteReferenceFields({
  idPrefix,
  returnType,
  bills,
  supplierBillId,
  selectedBill,
  onBillChange,
  onLoadBillLines,
  grns,
  grnId,
  onGrnChange,
  disabled = false,
}: DebitNoteReferenceFieldsProps) {
  return (
    <>
      <ErpFormField
        htmlFor={`${idPrefix}-bill`}
        label="Source Supplier Bill (Optional)"
        labelAction={
          selectedBill && selectedBill.lines.length > 0 ? (
            <ErpButton
              type="button"
              variant="ghost"
              size="xs"
              disabled={disabled}
              onClick={onLoadBillLines}
              className="h-auto px-1.5 py-0.5 text-[11px] font-medium text-accent"
            >
              Load Bill Lines
            </ErpButton>
          ) : undefined
        }
        hint="Only Approved, Partially Paid, or Paid bills can be debited."
      >
        <ErpSelect
          id={`${idPrefix}-bill`}
          name="supplier_bill_id"
          disabled={disabled}
          noMargin
          className={ERP_SPLIT_INPUT_CLASS}
          value={supplierBillId}
          onChange={(e) => onBillChange(e.target.value)}
        >
          <option value="">Standalone Supplier Credit (No Bill)</option>
          {bills.map((b) => (
            <option key={b.id} value={b.id}>
              {b.bill_number} — {formatIdr(b.total_amount)} ({b.status})
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-grn`}
        label="Goods Received Note (Optional)"
        hint={
          returnType === "PHYSICAL_RETURN"
            ? "Optional GRN reference for returned physical goods."
            : undefined
        }
      >
        <ErpSelect
          id={`${idPrefix}-grn`}
          name="goods_received_note_id"
          disabled={disabled}
          noMargin
          className={ERP_SPLIT_INPUT_CLASS}
          value={grnId}
          onChange={(e) => onGrnChange(e.target.value)}
        >
          <option value="">No specific GRN linked</option>
          {grns.map((g) => (
            <option key={g.id} value={g.id}>
              {g.grn_number}
              {g.po_number ? ` (PO ${g.po_number})` : ""}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>
    </>
  );
}
