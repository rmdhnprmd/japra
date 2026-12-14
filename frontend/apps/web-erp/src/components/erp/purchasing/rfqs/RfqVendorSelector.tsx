"use client";

import type { SupplierDto } from "@japra/api-contract";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpCheckbox, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useState } from "react";

interface RfqVendorSelectorProps {
  suppliers: SupplierDto[];
  selectedSupplierIds: string[];
  disabled?: boolean;
  onToggleSupplier: (supplierId: string) => void;
}

export function RfqVendorSelector({
  suppliers,
  selectedSupplierIds,
  disabled = false,
  onToggleSupplier,
}: RfqVendorSelectorProps) {
  const [filter, setFilter] = useState("");
  const needle = filter.trim().toLowerCase();
  const visible = needle
    ? suppliers.filter(
        (s) =>
          s.name.toLowerCase().includes(needle) ||
          s.code.toLowerCase().includes(needle),
      )
    : suppliers;

  return (
    <ErpSplitFormSection
      title={`Invited Suppliers (${selectedSupplierIds.length} / 30)`}
      description="Select 1–30 suppliers to invite for competitive quotation."
      actions={
        <div className="w-48">
          <ErpInput
            type="search"
            noMargin
            placeholder="Filter suppliers..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="h-8 text-xs"
          />
        </div>
      }
    >
      {suppliers.length === 0 ? (
        <p className="text-xs text-muted">No active suppliers available.</p>
      ) : (
        <div className="grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2">
          {visible.map((sup) => {
            const checked = selectedSupplierIds.includes(sup.id);
            return (
              <label
                key={sup.id}
                className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-bg/40 p-2.5 text-xs transition hover:border-accent"
              >
                <ErpCheckbox
                  checked={checked}
                  disabled={disabled || (!checked && selectedSupplierIds.length >= 30)}
                  onChange={() => onToggleSupplier(sup.id)}
                />
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{sup.name}</p>
                  <p className="truncate font-mono text-[11px] text-muted">
                    {sup.code}
                    {sup.pic_name ? ` · ${sup.pic_name}` : ""}
                  </p>
                </div>
              </label>
            );
          })}
        </div>
      )}
    </ErpSplitFormSection>
  );
}
