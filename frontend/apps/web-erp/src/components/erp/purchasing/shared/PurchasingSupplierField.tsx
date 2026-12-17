"use client";

import type { SupplierDto } from "@japra/api-contract";
import { ErpPartySelectField } from "@/components/erp/shared/forms/ErpPartySelectField";

interface PurchasingSupplierFieldProps {
  idPrefix: string;
  suppliers: SupplierDto[];
  supplierId: string;
  selectedSupplier: SupplierDto | null;
  archivedSupplier?: {
    id: string;
    code?: string | null;
    name?: string | null;
  } | null;
  showManageLink?: boolean;
  onSupplierChange: (supplierId: string) => void;
  disabled?: boolean;
  variant?: "card" | "sheet";
}

/**
 * Shared vendor selector and terms/contact preview used in Purchasing document creation and edit forms.
 */
export function PurchasingSupplierField({
  idPrefix,
  suppliers,
  supplierId,
  selectedSupplier,
  archivedSupplier,
  showManageLink = true,
  onSupplierChange,
  disabled = false,
  variant = "sheet",
}: PurchasingSupplierFieldProps) {
  return (
    <ErpPartySelectField
      id={`${idPrefix}-supplier`}
      name="supplier_id"
      label="Supplier"
      placeholder="Select supplier..."
      emptyHint="No suppliers registered yet. Add a supplier in the Suppliers menu first."
      manageHref={showManageLink ? "/purchasing/suppliers" : undefined}
      manageLabel={showManageLink ? "Manage Vendors →" : undefined}
      parties={suppliers}
      value={supplierId}
      selectedParty={selectedSupplier}
      archivedFallback={
        archivedSupplier
          ? { ...archivedSupplier, fallbackName: "Archived supplier" }
          : null
      }
      onChange={onSupplierChange}
      disabled={disabled}
      variant={variant}
      showPic
      cardPhoneLabel="WhatsApp / Phone"
    />
  );
}
