"use client";

import type { ProductDto, ProjectSummaryDto } from "@japra/api-contract";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpEmptyProductCatalogCallout } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import { PurchaseOrderLineItemsEditor } from "./PurchaseOrderLineItemsEditor";
import type { DraftPoLineState } from "./purchaseOrderLineUtils";

interface PurchaseOrderLineItemsSheetSectionProps {
  idPrefix: string;
  title: string;
  description: string;
  lines: DraftPoLineState[];
  products: ProductDto[];
  projects?: ProjectSummaryDto[];
  branchId?: string | null;
  submitting?: boolean;
  showLineNotes?: boolean;
  onAddLine: () => void;
  onUpdateLine: (key: string, patch: Partial<DraftPoLineState>) => void;
  onRemoveLine: (key: string) => void;
}

/**
 * Line-items section for Purchasing `/create` split sheets. Falls back to the
 * empty product catalog callout when no active SKUs exist yet.
 */
export function PurchaseOrderLineItemsSheetSection({
  idPrefix,
  title,
  description,
  lines,
  products,
  projects = [],
  branchId,
  submitting = false,
  showLineNotes = true,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
}: PurchaseOrderLineItemsSheetSectionProps) {
  if (products.length === 0) {
    return (
      <ErpSplitFormSection title={title} description={description}>
        <ErpEmptyProductCatalogCallout />
      </ErpSplitFormSection>
    );
  }

  return (
    <PurchaseOrderLineItemsEditor
      variant="sheet"
      idPrefix={idPrefix}
      title={title}
      description={description}
      lines={lines}
      products={products}
      projects={projects}
      branchId={branchId}
      submitting={submitting}
      showLineNotes={showLineNotes}
      onAddLine={onAddLine}
      onUpdateLine={onUpdateLine}
      onRemoveLine={onRemoveLine}
    />
  );
}
