"use client";

import type { ProductDto } from "@japra/api-contract";
import type { ReactNode } from "react";
import { SalesLineItemsEditor } from "@/components/erp/sales/shared/SalesLineItemsEditor";
import type { DraftSalesLineState } from "@/components/erp/sales/shared/salesLineUtils";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSheetSummaryStrip } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";

interface SalesDraftCustomerBranchStripProps {
  customerName?: string | null;
  customerAvatarDataUrl?: string | null;
  branchName?: string | null;
  branchLabel?: string;
  referenceItem?: {
    label: string;
    value: ReactNode;
    mono?: boolean;
  };
}

/**
 * Unboxed hairline-divided customer + branch (+ optional reference) strip
 * shared by draft edit modals (Quotation, Sales Order, Credit Note) where
 * customer, branch, and source document are fixed after creation.
 */
export function SalesDraftCustomerBranchStrip({
  customerName,
  customerAvatarDataUrl,
  branchName,
  branchLabel = "Issuing Branch",
  referenceItem,
}: SalesDraftCustomerBranchStripProps) {
  const resolvedCustomer = customerName?.trim() || "Customer";
  const resolvedBranch = branchName?.trim() || "—";

  const items = [
    {
      label: "Customer",
      value: (
        <span className="inline-flex min-w-0 items-center gap-2">
          <ErpUserAvatar
            src={customerAvatarDataUrl}
            name={resolvedCustomer}
            size="xs"
          />
          <span className="truncate">{resolvedCustomer}</span>
        </span>
      ),
    },
    ...(referenceItem ? [referenceItem] : []),
    {
      label: branchLabel,
      value: resolvedBranch,
    },
  ];

  return <ErpSheetSummaryStrip items={items} />;
}

interface SalesDraftLineItemsSectionProps {
  idPrefix: string;
  title: string;
  description: string;
  loadingProducts: boolean;
  lines: DraftSalesLineState[];
  products: ProductDto[];
  branchId?: string | null;
  submitting?: boolean;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<DraftSalesLineState>) => void;
  onRemoveLine: (key: string) => void;
}

/**
 * Sheet-variant line-items editor with a matching loading placeholder for
 * Sales draft edit modals.
 */
export function SalesDraftLineItemsSection({
  idPrefix,
  title,
  description,
  loadingProducts,
  lines,
  products,
  branchId,
  submitting = false,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: SalesDraftLineItemsSectionProps) {
  if (loadingProducts) {
    return (
      <ErpSplitFormSection
        title={title}
        description="Loading branch product catalog..."
        className="py-6"
      >
        <ErpStatusBox message="Loading branch product catalog..." />
      </ErpSplitFormSection>
    );
  }

  return (
    <SalesLineItemsEditor
      variant="sheet"
      idPrefix={idPrefix}
      title={title}
      description={description}
      lines={lines}
      products={products}
      branchId={branchId}
      submitting={submitting}
      onAddLine={onAddLine}
      onUpdateLine={onUpdateLine}
      onRemoveLine={onRemoveLine}
    />
  );
}

export function formatSalesDraftItemsSummary(
  lines: ReadonlyArray<DraftSalesLineState>,
  totalQty: number,
): string {
  const selectedItemCount = lines.filter((l) => Boolean(l.product_id)).length;
  return `${selectedItemCount} SKU${selectedItemCount === 1 ? "" : "s"} · ${totalQty} unit${totalQty === 1 ? "" : "s"}`;
}
