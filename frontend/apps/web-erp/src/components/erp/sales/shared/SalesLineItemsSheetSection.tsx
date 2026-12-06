"use client";

import type { ProductDto } from "@japra/api-contract";
import { SalesLineItemsEditor } from "@/components/erp/sales/shared/SalesLineItemsEditor";
import type { DraftSalesLineState } from "@/components/erp/sales/shared/salesLineUtils";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpEmptyProductCatalogCallout } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";

interface SalesLineItemsSheetSectionProps {
  idPrefix: string;
  title: string;
  description: string;
  lines: DraftSalesLineState[];
  products: ProductDto[];
  branchId?: string | null;
  submitting?: boolean;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<DraftSalesLineState>) => void;
  onRemoveLine: (key: string) => void;
}

/**
 * Line-items section for Sales `/create` split sheets. Falls back to the empty
 * product catalog callout when no sellable SKUs exist yet.
 */
export function SalesLineItemsSheetSection({
  idPrefix,
  title,
  description,
  lines,
  products,
  branchId,
  submitting = false,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: SalesLineItemsSheetSectionProps) {
  if (products.length === 0) {
    return (
      <ErpSplitFormSection title={title} description={description}>
        <ErpEmptyProductCatalogCallout />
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
