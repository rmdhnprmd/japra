"use client";

import { Boxes, FileCheck2, PackagePlus } from "lucide-react";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
} from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";
import type { ProductFormValues, UomConversionRow } from "./productFormTypes";

interface ProductSummaryCardProps {
  branchName: string;
  categoryName: string | null;
  values: ProductFormValues;
  uoms: UomConversionRow[];
  submitting: boolean;
}

export function ProductSummaryCard({
  branchName,
  categoryName,
  values,
  uoms,
  submitting,
}: ProductSummaryCardProps) {
  const baseUom = values.baseUom.trim() || "Pcs";
  const parsedSellPrice = Math.max(0, Number(values.sellPrice) || 0);
  const parsedReorderLevel = Math.max(0, Number(values.reorderLevel) || 0);
  const parsedTaxPercent = Math.round((Number(values.taxRate) || 0) * 100);
  const validUomCount = uoms.filter(
    (u) => u.uom_name.trim() && Number(u.conversion_to_base) > 0,
  ).length;

  return (
    <ErpDocumentSummarySidebar
      icon={FileCheck2}
      title="Product Summary"
      rows={[
        { label: "Branch", value: branchName || "—" },
        { label: "Category", value: categoryName || "Uncategorized" },
        {
          label: "SKU",
          mono: true,
          bold: true,
          value: values.sku.trim() ? values.sku.trim().toUpperCase() : "—",
        },
        { label: "Name", value: values.name.trim() || "Not entered" },
        { label: "Base UoM", mono: true, value: baseUom },
        {
          label: "Sell Price",
          mono: true,
          bold: true,
          value: formatIdr(parsedSellPrice),
        },
        { label: "Tax (PPN)", mono: true, value: `${parsedTaxPercent}%` },
        {
          label: "Min Reorder",
          mono: true,
          value: `${parsedReorderLevel} ${baseUom}`,
        },
        {
          label: "Alt UoMs",
          mono: true,
          value: `${validUomCount} ${validUomCount === 1 ? "unit" : "units"}`,
        },
      ]}
      cancelHref="/inventory/products"
      actions={
        <ErpButton
          type="submit"
          variant="primary"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={submitting}
          className="gap-2"
        >
          <PackagePlus className="size-3.5" aria-hidden />
          <span>{submitting ? "Saving Product..." : "Create Product"}</span>
        </ErpButton>
      }
      asideNotice={
        <ErpFormAsideNotice icon={Boxes} title="PSAK 202 Valuation">
          New SKUs start with zero stock. Moving Average Cost calculates automatically when a Goods
          Received Note (GRN) or Stock Count is approved.
        </ErpFormAsideNotice>
      }
    />
  );
}
