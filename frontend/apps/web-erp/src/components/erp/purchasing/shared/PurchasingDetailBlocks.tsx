"use client";

import type { ReactNode } from "react";
import { ErpDetailIdentityHeader } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCopyButton } from "@/components/erp/shared/ui/ErpCopyButton";

/**
 * Standard document header subtitle (`Supplier · PIC: <name>`) across Purchasing detail pages.
 */
export function formatPurchasingDocumentSubtitle(party: {
  supplier_name?: string | null;
  supplier_pic_name?: string | null;
}): string {
  const supplierName = party.supplier_name?.trim() || "Supplier";
  const picName = party.supplier_pic_name?.trim();
  return picName ? `${supplierName} · PIC: ${picName}` : supplierName;
}

interface PurchasingDetailSupplierIdentityHeaderProps {
  supplierId?: string | null;
  supplierName?: string | null;
  supplierCode?: string | null;
  supplierAvatarDataUrl?: string | null;
  badges?: ReactNode;
  documentNumber: string;
  documentNumberLabel: string;
}

/**
 * Reusable Quiet Luxury supplier identity header for Purchasing transactional detail sheets
 * (Purchase Order, Goods Received Note, Supplier Bill).
 */
export function PurchasingDetailSupplierIdentityHeader({
  supplierId,
  supplierName,
  supplierCode,
  supplierAvatarDataUrl,
  badges,
  documentNumber,
  documentNumberLabel,
}: PurchasingDetailSupplierIdentityHeaderProps) {
  const resolvedName = supplierName?.trim() || "Supplier";
  const resolvedCode = supplierCode?.trim();

  return (
    <ErpDetailIdentityHeader
      name={resolvedName}
      href={supplierId ? `/purchasing/suppliers/${supplierId}` : undefined}
      code={resolvedCode || documentNumber}
      codeLabel={resolvedCode ? "supplier code" : documentNumberLabel}
      avatarSrc={supplierAvatarDataUrl}
      badges={badges}
      aside={
        resolvedCode ? (
          <div className="flex items-center gap-1.5 rounded-lg border border-line bg-bg/60 px-2.5 py-1">
            <span className="font-mono text-xs font-medium tracking-tight text-ink">
              {documentNumber}
            </span>
            <ErpCopyButton
              value={documentNumber}
              ariaLabel={`Copy ${documentNumberLabel}`}
              title={`Copy ${documentNumber}`}
              className="cursor-pointer p-0.5 text-muted/80 hover:text-ink"
              iconClassName="size-3"
            />
          </div>
        ) : undefined
      }
    />
  );
}

export {
  PurchasingDetailBranchField,
  PurchasingDetailNotesBlock,
  PurchasingDetailSupplierPicField,
} from "./PurchasingDetailFields";
