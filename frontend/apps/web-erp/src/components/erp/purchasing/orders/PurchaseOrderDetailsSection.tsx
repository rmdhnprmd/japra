"use client";

import type { SupplierDto } from "@japra/api-contract";
import { Building2 } from "lucide-react";
import Link from "next/link";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import type { ActiveModuleBranch, EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";

interface PurchaseOrderDetailsSectionProps {
  isAllBranchesScope: boolean;
  activeBranches: ActiveModuleBranch[];
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  onBranchChange: (branchId: string) => void;
  deliveryDate: string;
  onDeliveryDateChange: (value: string) => void;
  suppliers: SupplierDto[];
  supplierId: string;
  selectedSupplier: SupplierDto | null;
  onSupplierChange: (supplierId: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
}

export function PurchaseOrderDetailsSection({
  isAllBranchesScope,
  activeBranches,
  effectiveBranchId,
  effectiveBranch,
  onBranchChange,
  deliveryDate,
  onDeliveryDateChange,
  suppliers,
  supplierId,
  selectedSupplier,
  onSupplierChange,
  notes,
  onNotesChange,
}: PurchaseOrderDetailsSectionProps) {
  return (
    <ErpFormSectionCard
      icon={Building2}
      title="Supplier & Delivery Details"
      description="Select the receiving branch, supplier, expected delivery date, and PO notes."
    >
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <ErpBranchScopeField
          id="create-po-branch"
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveBranchId}
          effectiveBranch={effectiveBranch}
          activeBranches={activeBranches}
          onChange={onBranchChange}
        />

        <ErpFormField htmlFor="create-po-delivery-date" label="Expected Delivery Date">
          <ErpInput
            id="create-po-delivery-date"
            name="expected_delivery_date"
            type="date"
            value={deliveryDate}
            onChange={(e) => onDeliveryDateChange(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="create-po-supplier"
          label="Supplier"
          required
          className="sm:col-span-2"
          labelAction={
            <Link
              href="/purchasing/suppliers"
              className="text-[11px] font-medium text-accent hover:underline"
            >
              Manage Vendors →
            </Link>
          }
          hint={
            suppliers.length === 0 ? (
              <span className="text-warning-ink">
                No suppliers registered yet. Add a supplier in the Suppliers menu first.
              </span>
            ) : undefined
          }
        >
          <ErpSelect
            id="create-po-supplier"
            name="supplier_id"
            required
            value={supplierId}
            onChange={(e) => onSupplierChange(e.target.value)}
          >
            <option value="">Select supplier...</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        {selectedSupplier ? (
          <div className="sm:col-span-2 rounded-xl border border-line bg-bg/60 p-3 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">
                {selectedSupplier.code} — {selectedSupplier.name}
              </span>
              <ErpStatusBadge tone="neutral" className="bg-surface font-normal">
                Terms: NET {selectedSupplier.payment_terms_days} days
              </ErpStatusBadge>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-muted">
              <span>Email: {selectedSupplier.contact_email ?? "Not set"}</span>
              <span>WhatsApp / Phone: {selectedSupplier.phone_number ?? "Not set"}</span>
              {selectedSupplier.tax_id_npwp ? (
                <span>NPWP: {selectedSupplier.tax_id_npwp}</span>
              ) : null}
            </div>
          </div>
        ) : null}

        <ErpFormField
          htmlFor="create-po-notes"
          label="Notes / Delivery Instructions"
          className="sm:col-span-2"
        >
          <ErpTextarea
            id="create-po-notes"
            name="notes"
            rows={2}
            maxLength={500}
            placeholder="e.g., Deliver to the rear warehouse before 3:00 PM; include the Tax Invoice (Faktur Pajak)."
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
          />
        </ErpFormField>
      </div>
    </ErpFormSectionCard>
  );
}
