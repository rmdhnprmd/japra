"use client";

import { ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";

const MOVEMENT_TYPE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "", label: "All movement types" },
  { value: "GRN", label: "GRN (Goods Received)" },
  { value: "GRN_REVERSAL", label: "GRN_REVERSAL (GRN Reversal)" },
  { value: "SALES_DO", label: "SALES_DO (Outbound DO)" },
  { value: "SALES_RETURN", label: "SALES_RETURN (Return Receipt)" },
  { value: "POS_SALE", label: "POS_SALE (POS Sale)" },
  { value: "POS_VOID", label: "POS_VOID (POS Void)" },
  { value: "POS_REFUND", label: "POS_REFUND (POS Refund)" },
  { value: "OPNAME_ADJ", label: "Stock Count Adjustment" },
  { value: "TRANSFER_OUT", label: "Transfer Out" },
  { value: "TRANSFER_IN", label: "Transfer In" },
  { value: "OPENING_BALANCE", label: "Opening Balance" },
];

export function MovementTypeFilterSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <ErpSelect
      id="inventory-movement-type"
      name="movement_type"
      aria-label="Filter stock movements by type"
      noMargin
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-9 w-auto bg-surface py-1.5"
    >
      {MOVEMENT_TYPE_OPTIONS.map((option) => (
        <option key={option.value || "ALL"} value={option.value}>
          {option.label}
        </option>
      ))}
    </ErpSelect>
  );
}
