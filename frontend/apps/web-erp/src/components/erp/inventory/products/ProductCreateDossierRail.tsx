"use client";

import type { ProductCategoryIconKey } from "@japra/api-contract";
import { ProductThumbnail } from "@japra/ui/product";
import { Boxes, PackagePlus } from "lucide-react";
import {
  ErpDossierRail,
  type ErpDossierSpecRow,
} from "@/components/erp/shared/documents/ErpDossierRail";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";
import type { ProductFormValues, UomConversionRow } from "./productFormTypes";

interface ProductCreateDossierRailProps {
  effectiveBranchId: string;
  branchName: string;
  categoryName: string | null;
  categoryIconKey: ProductCategoryIconKey | null;
  values: ProductFormValues;
  uoms: UomConversionRow[];
  submitting: boolean;
}

/**
 * Product-specific adapter over the shared ErpDossierRail.
 */
export function ProductCreateDossierRail({
  effectiveBranchId,
  branchName,
  categoryName,
  categoryIconKey,
  values,
  uoms,
  submitting,
}: ProductCreateDossierRailProps) {
  const trimmedSku = values.sku.trim().toUpperCase();
  const trimmedName = values.name.trim();
  const baseUom = values.baseUom.trim() || "Pcs";
  const parsedSellPrice = Math.max(0, Number(values.sellPrice) || 0);
  const parsedTaxRate = Math.max(0, Number(values.taxRate) || 0);
  const parsedTaxPercent = Math.round(parsedTaxRate * 100);
  const priceInclTax = Math.round(parsedSellPrice * (1 + parsedTaxRate));
  const parsedReorderLevel = Math.max(0, Number(values.reorderLevel) || 0);
  const validUomCount = uoms.filter(
    (u) => u.uom_name.trim() && Number(u.conversion_to_base) > 0,
  ).length;

  const requiredChecks = [
    Boolean(effectiveBranchId),
    Boolean(trimmedSku),
    Boolean(trimmedName),
    Boolean(values.baseUom.trim()),
  ];
  const completedRequired = requiredChecks.filter(Boolean).length;
  const isReady = completedRequired === requiredChecks.length;

  const subtitle = [trimmedSku || "No SKU yet", categoryName || "Uncategorized"].join(" · ");

  const rows: ErpDossierSpecRow[] = [
    { label: "Branch", value: branchName || "—" },
    { label: "Category", value: categoryName || "Uncategorized" },
    { label: "Barcode", value: values.barcode.trim() || "—", mono: true },
    {
      label: "Stock Tracking",
      value: values.isStockTracked ? "Tracked (PSAK 202)" : "Non-stock / Service",
    },
    {
      label: "Min Reorder",
      value: values.isStockTracked ? `${parsedReorderLevel} ${baseUom}` : "—",
      mono: true,
    },
    { label: "Rack / Bin", value: values.rackLocation.trim() || "—", mono: true },
    {
      label: "Alt UoMs",
      value:
        validUomCount > 0
          ? `${validUomCount} ${validUomCount === 1 ? "unit" : "units"}`
          : "Base only",
      mono: true,
    },
  ];

  return (
    <ErpDossierRail
      leadingVisual={
        <div className="aspect-[4/3] w-14 shrink-0 overflow-hidden rounded-lg border border-line bg-surface">
          <ProductThumbnail
            imageDataUrl={values.imageDataUrl}
            iconKey={categoryIconKey}
            name={trimmedName || "New Product"}
            categoryLabel={categoryName}
            size="thumb"
          />
        </div>
      }
      entityName={trimmedName}
      untitledLabel="Untitled Product"
      subtitle={subtitle}
      statusLabel="Catalog Status"
      ready={isReady}
      readyText="Ready to create"
      completedRequired={completedRequired}
      totalRequired={requiredChecks.length}
      highlight={
        <>
          <p className="text-[11.5px] font-medium text-muted">Default Sell Price</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-ink">
            {formatIdr(parsedSellPrice)}
          </p>
          <p className="mt-1.5 text-xs text-muted">
            PPN <span className="font-mono font-medium text-ink">{parsedTaxPercent}%</span> · per{" "}
            <span className="font-mono font-medium text-ink">{baseUom}</span>
            {parsedTaxRate > 0 && parsedSellPrice > 0 ? (
              <>
                {" · "}Incl. tax{" "}
                <span className="font-mono font-medium text-ink">
                  {formatIdr(priceInclTax)}
                </span>
              </>
            ) : null}
          </p>
        </>
      }
      rows={rows}
      governanceNote={{
        icon: Boxes,
        title: "PSAK 202 Valuation",
        description:
          "New SKUs start with zero stock. Moving Average Cost calculates automatically when a Goods Received Note (GRN) or Stock Count is approved.",
      }}
      submitAction={
        <ErpButton
          type="submit"
          variant="primary"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={submitting}
          className="gap-2"
        >
          <PackagePlus className="size-4" aria-hidden />
          <span>{submitting ? "Saving Product..." : "Create Product"}</span>
        </ErpButton>
      }
      cancelHref="/inventory/products"
      cancelLabel="Discard & Return to Products"
    />
  );
}
