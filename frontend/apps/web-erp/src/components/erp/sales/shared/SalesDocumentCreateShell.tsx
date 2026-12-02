"use client";

import type { ProductDto } from "@japra/api-contract";
import type { FormEvent, ReactNode } from "react";
import { SalesLineItemsEditor } from "@/components/erp/sales/shared/SalesLineItemsEditor";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import type { DraftSalesLineState } from "@/components/erp/sales/shared/salesLineUtils";
import { ErpDocumentCreateShell } from "@/components/erp/shared/documents/ErpDocumentCreateShell";
import { ErpEmptyProductCatalogCallout } from "@/components/erp/shared/line-items/ErpLineItemPrimitives";
import type { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";

type ErpFeedbackHandle = ReturnType<typeof useErpFeedback>;

interface SalesDocumentCreateShellProps {
  title: string;
  description: string;
  backHref: string;
  backLabel: string;
  feedback: ErpFeedbackHandle;
  loadingMaster: boolean;
  loadingMessage?: string;
  onSubmit: (e: FormEvent) => void;
  detailsSection: ReactNode;
  sidebar: ReactNode;
  itemsSection?: ReactNode;
  idPrefix?: string;
  itemsTitle?: string;
  itemsDescription?: string;
  lines?: DraftSalesLineState[];
  products?: ProductDto[];
  branchId?: string;
  submitting?: boolean;
  onAddLine?: () => void;
  onUpdateLine?: (key: string, patch: Partial<DraftSalesLineState>) => void;
  onRemoveLine?: (key: string) => void;
}

/**
 * Shared two-column `/create` shell for multi-item B2B Sales documents
 * (Quotations, Sales Orders, and Credit Notes).
 */
export function SalesDocumentCreateShell({
  title,
  description,
  backHref,
  backLabel,
  feedback,
  loadingMaster,
  loadingMessage = "Loading customers and SKU catalog...",
  onSubmit,
  detailsSection,
  sidebar,
  itemsSection,
  idPrefix = "sales-doc",
  itemsTitle = "Line Items",
  itemsDescription = "",
  lines = [],
  products = [],
  branchId = "",
  submitting = false,
  onAddLine = () => {},
  onUpdateLine = () => {},
  onRemoveLine = () => {},
}: SalesDocumentCreateShellProps) {
  const renderedLinesSection =
    itemsSection ??
    (products.length === 0 ? (
      <ErpEmptyProductCatalogCallout />
    ) : (
      <SalesLineItemsEditor
        lines={lines}
        products={products}
        branchId={branchId}
        submitting={submitting}
        idPrefix={idPrefix}
        title={itemsTitle}
        description={itemsDescription}
        onAddLine={onAddLine}
        onUpdateLine={onUpdateLine}
        onRemoveLine={onRemoveLine}
      />
    ));

  return (
    <ErpDocumentCreateShell
      title={title}
      description={description}
      backHref={backHref}
      backLabel={backLabel}
      subNav={<SalesSubNav />}
      feedback={feedback}
      loadingMaster={loadingMaster}
      loadingMessage={loadingMessage}
      onSubmit={onSubmit}
      detailsSection={detailsSection}
      linesSection={renderedLinesSection}
      sidebar={sidebar}
    />
  );
}
