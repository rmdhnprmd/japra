"use client";

import type { PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatEnumLabel } from "@/lib/workspace/formatters";

export interface ArchivedOptionFallback {
  id: string;
  label: string;
}

interface SupplierBillReferenceFieldsProps {
  isCreate: boolean;
  idPrefix: string;
  suppliers: SupplierDto[];
  orders: PurchaseOrderDto[];
  selectedPo: PurchaseOrderDto | null;
  supplierId: string;
  dueDate: string;
  poId: string;
  onSupplierChange: (value: string) => void;
  onDueDateChange: (value: string) => void;
  onPoChange: (value: string) => void;
  onApplyPoLines: (po: PurchaseOrderDto) => void;
  branchSlot?: ReactNode;
  archivedSupplierFallback?: ArchivedOptionFallback | null;
  archivedPoFallback?: ArchivedOptionFallback | null;
}

/**
 * Party, schedule, branch, and optional Purchase Order reference fields for a Supplier Bill.
 */
export function SupplierBillReferenceFields({
  isCreate,
  idPrefix,
  suppliers,
  orders,
  selectedPo,
  supplierId,
  dueDate,
  poId,
  onSupplierChange,
  onDueDateChange,
  onPoChange,
  onApplyPoLines,
  branchSlot,
  archivedSupplierFallback,
  archivedPoFallback,
}: SupplierBillReferenceFieldsProps) {
  const supplierField = (
    <ErpFormField
      htmlFor={`${idPrefix}-supplier-id`}
      label="Supplier"
      required
      labelAction={
        isCreate ? (
          <Link
            href="/purchasing/suppliers/create"
            className="text-[11px] font-medium text-accent hover:underline"
          >
            + Add Supplier
          </Link>
        ) : undefined
      }
    >
      <ErpSelect
        id={`${idPrefix}-supplier-id`}
        name={isCreate ? "supplier_id" : undefined}
        required
        value={supplierId}
        onChange={(e) => onSupplierChange(e.target.value)}
      >
        {isCreate ? <option value="">Select supplier...</option> : null}
        {archivedSupplierFallback ? (
          <option value={archivedSupplierFallback.id}>{archivedSupplierFallback.label}</option>
        ) : null}
        {suppliers.map((s) => (
          <option key={s.id} value={s.id}>
            {s.code} — {s.name}
          </option>
        ))}
      </ErpSelect>
    </ErpFormField>
  );

  const dueDateField = (
    <ErpFormField htmlFor={`${idPrefix}-due-date`} label="Due Date" required>
      <ErpInput
        id={`${idPrefix}-due-date`}
        name={isCreate ? "due_date" : undefined}
        type="date"
        required
        value={dueDate}
        onChange={(e) => onDueDateChange(e.target.value)}
      />
    </ErpFormField>
  );

  return (
    <>
      {branchSlot ? (
        <>
          {branchSlot}
          {dueDateField}
          {supplierField}
        </>
      ) : (
        <>
          {supplierField}
          {dueDateField}
        </>
      )}

      <ErpFormField
        htmlFor={`${idPrefix}-purchase-order-id`}
        label="Link Purchase Order (Optional)"
        labelAction={
          selectedPo && selectedPo.lines.length > 0 ? (
            <ErpButton
              variant="ghost"
              size="xs"
              onClick={() => onApplyPoLines(selectedPo)}
              className="px-1.5 text-accent hover:bg-accent/10 hover:text-accent"
            >
              Copy items from PO
            </ErpButton>
          ) : undefined
        }
      >
        <ErpSelect
          id={`${idPrefix}-purchase-order-id`}
          name={isCreate ? "purchase_order_id" : undefined}
          value={poId}
          onChange={(e) => onPoChange(e.target.value)}
        >
          <option value="">No PO / Non-PO Expense...</option>
          {archivedPoFallback ? (
            <option value={archivedPoFallback.id}>{archivedPoFallback.label}</option>
          ) : null}
          {orders.map((po) => (
            <option key={po.id} value={po.id}>
              {po.po_number} — {po.supplier_name ?? "Supplier"} ({formatEnumLabel(po.status)})
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>
    </>
  );
}
